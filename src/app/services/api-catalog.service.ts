import { computed, Injectable, signal } from '@angular/core';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { BankingApi, ConsumerProfile } from '../models/api.model';
import { fileKeys, Manifest, Publication, Repository, revision } from '../models/referential.model';
import { validate } from './validation';

const versions = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

class PublicationMismatch extends Error {}

export function newestFirst<T extends { version: string }>(entries: readonly T[] | null): T[] {
  return [...(entries ?? [])].sort((a, b) =>
    versions.compare(b.version.replace(/^v/i, ''), a.version.replace(/^v/i, '')),
  );
}

export function digest(bytes: Uint8Array) {
  return bytesToHex(sha256(bytes));
}

export async function fetchBytes(path: string) {
  const response = await fetch('data/' + path, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(path);
  return new Uint8Array(await response.arrayBuffer());
}

@Injectable({ providedIn: 'root' })
export class ApiCatalogService {
  readonly published = signal<Publication | null>(null);
  readonly error = signal('');
  private loading?: Promise<boolean>;

  refresh(): Promise<boolean> {
    return this.loading ??= this.load().finally(() => this.loading = undefined);
  }

  private async load(): Promise<boolean> {
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true });
      const manifest: Manifest = JSON.parse(decoder.decode(await fetchBytes('manifest.json')));
      if (manifest.schemaVersion !== 1 || !Number.isSafeInteger(manifest.version) || manifest.version < 1) {
        throw new Error('Version incompatible');
      }
      const current = this.published();
      if (!current || revision(current.manifest) !== revision(manifest)) {
        const entries = await Promise.all(fileKeys.map(async key => {
          const bytes = await fetchBytes(key + '.json?v=' + manifest.files[key]);
          if (digest(bytes) !== manifest.files[key]) {
            throw new PublicationMismatch('Le fichier ' + key + '.json ne correspond pas au manifeste de publication.');
          }
          const value = JSON.parse(decoder.decode(bytes));
          return [key, key === 'apis' ? value.apis : value];
        }));
        const data: Repository = Object.fromEntries(entries);
        const report = validate(data);
        if (report.errors.length) throw new Error(report.errors[0]);
        this.published.set({ data, manifest });
      }
      this.error.set('');
      return true;
    } catch (error) {
      console.error(error);
      const reason = error instanceof PublicationMismatch
        ? error.message : 'Vérifiez la connexion ou les fichiers du référentiel.';
      this.error.set('Impossible de vérifier la publication. ' + reason);
      return false;
    }
  }

  private readonly index = computed(() => {
    const raw = this.published()!.data;
    const profiles = new Map<string, ConsumerProfile>();
    for (const [key, profile] of Object.entries(raw.consumers)) {
      profiles.set(key, { ...profile, apis: [], domains: [] });
    }
    const apis: BankingApi[] = raw.apis.map((entry, index) => ({
      ...entry, id: index + 1, versions: newestFirst(entry.versions),
      consumers: entry.consumers.map(ref => ({ ...ref, ...raw.consumers[ref.name] })),
    }));
    raw.apis.forEach((entry, index) => {
      for (const ref of entry.consumers) profiles.get(ref.name)!.apis.push(apis[index]);
    });
    const consumers = [...profiles.values()].sort((a,b) => versions.compare(a.name,b.name));
    for (const profile of consumers) {
      profile.domains = [...new Set(profile.apis.map(api => api.category))].sort(versions.compare);
    }
    return { apis, consumers, used: apis.filter(api => api.consumers.length) };
  });
  get allApis() { return this.index().apis; }
  get consumers() { return this.index().consumers; }
  get usedApis() { return this.index().used; }
  get totalApis() { return this.allApis.length; }
  getApiById(id: number) { return this.allApis.find(api => api.id === id); }
}
