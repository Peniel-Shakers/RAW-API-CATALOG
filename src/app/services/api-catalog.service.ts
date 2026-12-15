import { Injectable } from '@angular/core';
import data from '../data/apis.json';
import profiles from '../data/consumers.json';
import { ApiConsumer, BankingApi, ConsumerProfile } from '../models/api.model';

const consumerDetails: Record<string, Partial<ApiConsumer>> = profiles;

const collator = new Intl.Collator('fr', { sensitivity: 'base' });

@Injectable({ providedIn: 'root' })
export class ApiCatalogService {
  private readonly apis: BankingApi[] = data.apis.map((entry, index) => ({
    ...entry,
    id: index + 1,
    method: entry.type,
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
          profiles.set(consumer.name, { ...consumer, apis: [api] });
        }
      }
    }
    return [...profiles.values()].sort((a, b) => collator.compare(a.name, b.name));
  }
}
