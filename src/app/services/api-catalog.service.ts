import { Injectable } from '@angular/core';
import data from '../data/apis.json';
import profiles from '../data/consumers.json';
import { ApiConsumer, ApiVersion, BankingApi, ConsumerProfile } from '../models/api.model';

const consumerDetails: Record<string, Partial<ApiConsumer>> = profiles;

const collator = new Intl.Collator('fr', { sensitivity: 'base' });

const versions = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

export function newestFirst<T extends { version: string }>(entries: readonly T[] | null): T[] {
  return [...(entries ?? [])].sort((a, b) =>
    versions.compare(b.version.replace(/^v/i, ''), a.version.replace(/^v/i, '')),
  );
}

function protocol(type: string): BankingApi['type'] {
  if (type === 'REST' || type === 'SOAP') return type;
  throw new Error('Type d’API inconnu : ' + type);
}

@Injectable({ providedIn: 'root' })
export class ApiCatalogService {
  private readonly apis: BankingApi[] = data.apis.map((entry, index) => ({
    ...entry,
    type: protocol(entry.type),
    id: index + 1,
    versions: newestFirst<ApiVersion>(entry.versions),
    consumers: (entry.consumers as ApiConsumer[]).map((consumer) => ({
      ...consumer,
      ...consumerDetails[consumer.name],
    })),
  }));

  readonly allApis = this.apis;
  readonly totalApis = this.apis.length;
  readonly usedApis = this.apis.filter((api) => api.consumers.length);
  readonly consumers = this.groupConsumers();

  getApiById(id: number): BankingApi | undefined {
    return this.apis.find((api) => api.id === id);
  }

  private groupConsumers(): ConsumerProfile[] {
    const profiles = new Map<string, ConsumerProfile>();
    for (const api of this.apis) {
      for (const consumer of api.consumers) {
        const profile = profiles.get(consumer.name);
        if (profile) {
          profile.apis.push(api);
        } else {
          profiles.set(consumer.name, { ...consumer, apis: [api], domains: [] });
        }
      }
    }
    for (const profile of profiles.values()) {
      profile.domains = [...new Set(profile.apis.map(api => api.category))].sort(collator.compare);
    }
    return [...profiles.values()].sort((a, b) => collator.compare(a.name, b.name));
  }
}
