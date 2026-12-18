import { listKeys, lists, methods, Repository } from '../models/referential.model';

export function validate(data: Repository) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const text = (s: unknown) => typeof s === 'string' && s.trim().length > 0;
  const object = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  function unique(values: string[], label: string) {
    const seen = new Set<string>();
    for (const value of values) {
      if (!text(value)) {
        errors.push(label + ' · valeur manquante');
        continue;
      }
      const key = value.trim().toLowerCase();
      if (seen.has(key)) errors.push(label + ' · doublon « ' + value + ' »');
      seen.add(key);
    }
  }
  try {
    const { apis, consumers, nomenclatures } = data;
    if (!Array.isArray(apis) || !object(consumers) || !object(nomenclatures)) throw Error();
    for (const key of listKeys) {
      if (!Array.isArray(nomenclatures[key])) throw Error();
      unique(nomenclatures[key], lists[key]);
    }
    const clients = Object.values(consumers);
    unique(Object.keys(consumers), 'Identifiant consommateur');
    unique(clients.map(c => c.name), 'Nom du consommateur');
    unique(apis.map(a => a.name), 'Nom de l’API');
    for (const client of clients) {
      if (client.description != null && typeof client.description !== 'string') throw Error();
      if (client.contacts != null && (!object(client.contacts) ||
          Object.values(client.contacts).some(v => v != null && typeof v !== 'string'))) throw Error();
      if (!client.description) warnings.push(client.name + ' · description absente');
      if (!client.image) warnings.push(client.name + ' · logo absent');
      if (client.image && !/^img\/[\w. -]+\.(png|jpe?g|webp)$/i.test(client.image)) {
        errors.push(client.name + ' · chemin du logo non valide');
      }
      for (const field of ['category','ecosystem','partner','integrationType','ownership','department'] as const) {
        const value = client[field];
        if (value && !nomenclatures[field].includes(value)) errors.push(client.name + ' · ' + lists[field]);
      }
      if (client.status && !nomenclatures.statuses.includes(client.status)) errors.push(client.name + ' · statut inconnu');
      if (client.lastUpdate && typeof client.lastUpdate !== 'string') throw Error();
    }
    for (const api of apis) {
      const fail = (message: string) => errors.push(api.name + ' · ' + message);
      if (!['REST','SOAP'].includes(api.type)) fail('Type attendu REST ou SOAP');
      if (!nomenclatures.domains.includes(api.category)) fail('Domaine inconnu');
      if (api.description != null && typeof api.description !== 'string') throw Error();
      if (!api.description) warnings.push(api.name + ' · description absente');
      if (!api.versions.length) warnings.push(api.name + ' · documentation absente');
      unique(api.consumers.map(c => c.name), api.name + ' · consommateur');
      for (const ref of api.consumers) {
        if (!Object.hasOwn(consumers, ref.name)) fail('Association inconnue · ' + ref.name);
      }
      unique(api.versions.map(v => v.version), api.name + ' · version');
      for (const v of api.versions) {
        if (!Array.isArray(v.endpoints) || (v.changes && !Array.isArray(v.changes))) throw Error();
        if (v.changes?.some(line => typeof line !== 'string') || (v.releaseDate != null && typeof v.releaseDate !== 'string')) throw Error();
        if (v.status && !nomenclatures.statuses.includes(v.status)) fail('Statut inconnu');
        if (!v.endpoints.some(e => e.url)) warnings.push(api.name + ' · ' + v.version + ' sans URL');
        for (const ep of v.endpoints) {
          if (ep.environment && !nomenclatures.environments.includes(ep.environment)) fail('Environnement inconnu');
          if (ep.url && !text(ep.url)) fail('Adresse invalide');
        }
        if (api.type === 'SOAP') {
          if (v.request || v.method || v.responses?.length) fail('Paramètres REST dans une version SOAP');
          if (v.soap && !object(v.soap)) fail('Documentation SOAP incorrecte');
          if (!v.soap?.input?.standard && !v.soap?.input?.xml) warnings.push(api.name + ' · entrée SOAP absente');
          for (const msg of [v.soap?.input,v.soap?.output]) {
            if (msg && !object(msg)) fail('Message SOAP incorrect');
            if (msg?.xml && new DOMParser().parseFromString(msg.xml, 'application/xml').querySelector('parsererror')) {
              fail(v.version + ' · XML invalide');
            }
          }
          continue;
        }
        if (!methods.includes(v.method ?? '') || v.soap) fail(v.version + ' · méthode ou documentation REST invalide');
        const req = v.request;
        if (!req) warnings.push(api.name + ' · requête non documentée');
        if (req && !object(req)) fail('Requête incorrecte');
        if (req?.body === null && (req.bodyRequired || req.fields?.some(f => f.location === 'body'))) fail('Champs de corps sans corps');
        if (req?.bodyRequired != null && typeof req.bodyRequired !== 'boolean') fail('Présence du corps invalide');
        for (const value of [req?.headers, req?.path, req?.query]) {
          if (value !== undefined && !object(value)) fail('Objet JSON attendu');
        }
        unique((req?.fields ?? []).map(f => f.location + '.' + f.name), api.name + ' · champ');
        for (const field of req?.fields ?? []) {
          if (!text(field.name) || !text(field.type) || typeof field.required !== 'boolean' ||
            !['path','query','headers','body'].includes(field.location) ||
            (field.location === 'path' && !field.required)) fail('Champ invalide ou paramètre de chemin facultatif');
        }
        unique((v.responses ?? []).map(r => String(r.status ?? r.type ?? '')), api.name + ' · code HTTP');
        for (const response of v.responses ?? []) {
          if (response.status == null && text(response.type)) {
            warnings.push(api.name + ' · ' + v.version + ' · code HTTP non renseigné');
            continue;
          }
          if (response.status == null || !Number.isInteger(response.status) || response.status < 100 || response.status > 599) fail('Code HTTP invalide');
        }
      }
    }
  } catch {
    errors.push('Structure non valide. Vérifiez les fichiers API, consommateurs et nomenclatures.');
  }
  return { errors, warnings };
}
