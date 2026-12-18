import { strToU8, unzipSync, zipSync } from 'fflate';
import { Draft, fileKeys, Manifest, Repository, revision } from '../models/referential.model';
import { digest, fetchBytes } from './api-catalog.service';
import { validate } from './validation';

const maxBytes = 32 * 1024 * 1024;
const imageName = /^img\/[\w. -]+\.(png|jpe?g|webp)$/i;
const types: Record<string,string> = { 'image/png':'png', 'image/jpeg':'jpg', 'image/webp':'webp' };

export async function logoPath(file: File) {
  const extension = types[file.type];
  if (!extension || file.size > 2 * 1024 * 1024) throw new Error('Logo PNG, JPEG ou WebP de 2 Mo maximum attendu.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = new TextDecoder().decode(bytes.slice(0,12));
  const valid = extension === 'png' ? bytes[0] === 137 && magic.slice(1,4) === 'PNG'
    : extension === 'jpg' ? bytes[0] === 255 && bytes[1] === 216
    : magic.startsWith('RIFF') && magic.endsWith('WEBP');
  if (!valid) throw new Error('Le format du logo ne correspond pas au fichier.');
  const bitmap = await createImageBitmap(file);
  bitmap.close();
  return 'img/logo-' + digest(bytes).slice(0,24) + '.' + extension;
}

function encode(value: unknown) {
  return strToU8(JSON.stringify(value, null, 2) + '\n');
}

function parse(bytes: Uint8Array, name: string) {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new Error('Fichier JSON invalide · ' + name); }
}

export function pack(data: Repository, version: number) {
  const entries: Record<string, Uint8Array> = {};
  const files = {} as Manifest['files'];
  for (const key of fileKeys) {
    const bytes = encode(key === 'apis' ? { apis: data.apis } : data[key]);
    entries['data/' + key + '.json'] = bytes;
    files[key] = digest(bytes);
  }
  const statistics = {
    apis: data.apis.length, consumers: Object.keys(data.consumers).length,
    associations: data.apis.reduce((sum,api) => sum + api.consumers.length, 0),
  };
  entries['data/manifest.json'] = encode({ version, schemaVersion: 1, files, statistics });
  return entries;
}

export async function exportBundle(source: Draft, kind: string) {
  const report = validate(source.data);
  if (report.errors.length) throw new Error(report.errors.join(' · '));
  const version = source.base.version + (kind === 'backup' ? 0 : 1);
  const entries = pack(source.data, version);
  if (kind === 'backup') {
    await Promise.all(fileKeys.map(async key => {
      const bytes = await fetchBytes(key + '.json');
      if (digest(bytes) !== source.base.files[key]) throw new Error('Publication en cours. Réessayez la sauvegarde.');
      entries['data/' + key + '.json'] = bytes;
    }));
    entries['data/manifest.json'] = encode(source.base);
  }
  const individual = entries['data/' + kind + '.json'];
  if (individual) {
    return { name: kind + '.json', blob: new Blob([new Uint8Array(individual)], { type: 'application/json' }) };
  }
  if (kind === 'draft') {
    delete entries['data/manifest.json'];
    entries['draft-base.json'] = encode(source.base);
  }
  const paths = new Set(Object.values(source.data.consumers).map(c => c.image).filter((s): s is string => !!s));
  const missing: string[] = [];
  await Promise.all([...paths].map(async path => {
    try {
      const file = source.logos[path];
      if (file) entries[path] = new Uint8Array(await file.arrayBuffer());
      else {
        const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw Error();
        entries[path] = new Uint8Array(await response.arrayBuffer());
      }
    } catch { missing.push(path); }
  }));
  if (missing.length && !confirm('Logos indisponibles · ' + missing.join(', ') + '. Continuer sans ces fichiers ?')) {
    throw new Error('Export annulé.');
  }
  if (Object.values(entries).reduce((n,b) => n + b.length, 0) > maxBytes) throw new Error('Archive supérieure à 32 Mo.');
  const zip = zipSync(entries, { level: 1 });
  return { name: 'rawbank-' + kind + '-v' + version + '.zip', blob: new Blob([new Uint8Array(zip)], { type: 'application/zip' }) };
}

export async function importBundle(files: File[], draft: Draft) {
  if (files.reduce((n,f) => n + f.size,0) > maxBytes) throw new Error('Import limité à 32 Mo.');
  const entries: Record<string, Uint8Array> = {};
  if (files.length === 1 && files[0].name.toLowerCase().endsWith('.zip')) {
    let total = 0;
    const seen = new Set<string>();
    const archive = unzipSync(new Uint8Array(await files[0].arrayBuffer()), {
      filter: entry => {
        if (entry.name.endsWith('/')) return false;
        total += entry.originalSize;
        if (total > maxBytes || seen.has(entry.name)) throw new Error('Archive trop grande ou entrées en double.');
        seen.add(entry.name);
        return imageName.test(entry.name) || /^(data\/)?(apis|consumers|nomenclatures|manifest|draft-base)\.json$/.test(entry.name);
      },
    });
    for (const [path,bytes] of Object.entries(archive)) {
      const name = path.replace(/^data\//,'');
      if (Object.hasOwn(entries,name)) throw new Error('Fichier en double · ' + name);
      entries[name] = bytes;
    }
  } else {
    for (const file of files) {
      if (!/^(apis|consumers|nomenclatures|manifest)\.json$/.test(file.name) || entries[file.name]) {
        throw new Error('Fichier inconnu ou en double · ' + file.name);
      }
      entries[file.name] = new Uint8Array(await file.arrayBuffer());
    }
  }
  const manifest = entries['manifest.json'] ? parse(entries['manifest.json'], 'manifest.json') : null;
  const origin = entries['draft-base.json'];
  if (origin && revision(parse(origin, 'draft-base.json')) !== revision(draft.base)) {
    throw new Error('Ce brouillon provient d’une autre publication. Comparez les versions avant de reporter les modifications.');
  }
  let imported = false;
  for (const key of fileKeys) {
    const name = key + '.json';
    const bytes = entries[name];
    if (manifest && (manifest.schemaVersion !== 1 || !bytes || digest(bytes) !== manifest.files?.[key])) {
      throw new Error('Manifeste incompatible ou incomplet · ' + name);
    }
    if (!bytes) continue;
    const value = parse(bytes,name);
    draft.data[key] = key === 'apis' ? value?.apis : value;
    imported = true;
  }
  if (!imported) throw new Error('Aucun fichier du référentiel trouvé.');
  const report = validate(draft.data);
  if (report.errors.length) throw new Error(report.errors.slice(0,4).join(' · '));
  for (const client of Object.values(draft.data.consumers)) {
    const path = client.image;
    if (!path || !entries[path]) continue;
    // Some legacy .png assets contain JPEG or WebP bytes.
    const first = entries[path][0];
    const type = first === 255 ? 'image/jpeg' : first === 137 ? 'image/png' : 'image/webp';
    const file = new File([new Uint8Array(entries[path])], path, { type });
    const hashed = await logoPath(file);
    // Never overwrite a published logo with different bytes under the same URL.
    if (path !== hashed) {
      const existing = await fetch(path, { cache: 'no-store' }).catch(() => null);
      if (!existing?.ok || digest(new Uint8Array(await existing.arrayBuffer())) !== digest(entries[path])) {
        client.image = hashed;
      }
    }
    draft.logos[client.image!] = file;
  }
  return draft;
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
