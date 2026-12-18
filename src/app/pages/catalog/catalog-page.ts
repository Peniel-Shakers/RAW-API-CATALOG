import { FrenchPipe, french } from '../../shared/french';
import { Referential } from '../referential/referential';
import { Component, computed, effect, untracked, ElementRef, inject, signal, viewChild } from '@angular/core';
import { CatalogDetails } from '../../details/catalog-details';
import { BankingApi, ConsumerProfile } from '../../models/api.model';
import { ApiCatalogService } from '../../services/api-catalog.service';
import { ConsumerLogo } from '../../shared/consumer-logo';
import { Pagination, pageSize } from '../../shared/pagination';
import { collator, searchable } from '../../shared/search';
import { ConsumerDirectory } from '../consumers/consumer-directory';

type Section = 'catalog' | 'consumers' | 'favorites' | 'referential';
type ApiFilter = 'all' | 'used' | 'unused';

const consumerStorageKey = 'rawbank.catalog.consumerFavorites';
const storageKey = 'rawbank.catalog.favorites';

@Component({
  selector: 'app-catalog-page',
  imports: [FrenchPipe, Referential, Pagination, ConsumerDirectory, ConsumerLogo, CatalogDetails],
  templateUrl: './catalog-page.html',
  host: { '(document:keydown)': 'handleShortcut($event)' },
})
export class CatalogPage {
  readonly panel = viewChild.required(CatalogDetails);
  readonly catalog = inject(ApiCatalogService);
  readonly section = signal<Section>('catalog');
  readonly query = signal('');
  readonly filter = signal<ApiFilter>('all');
  readonly ordering = signal('usage');
  readonly page = signal(1);
  readonly favorites = signal(this.readFavorites(storageKey, this.catalog.allApis));
  readonly consumerFavorites = signal(this.readFavorites(consumerStorageKey, this.catalog.consumers));
  readonly favoriteTabs = ['Tous', 'API', 'Consommateurs'];
  readonly favoriteTab = signal('Tous');
  readonly clientsOnly = computed(() => this.section() === 'consumers' ||
    (this.section() === 'favorites' && this.favoriteTab() === 'Consommateurs'));
  readonly mixed = computed(() => this.section() === 'favorites' && this.favoriteTab() === 'Tous');
  readonly announcement = signal('');

  private readonly searchField = viewChild<ElementRef<HTMLInputElement>>('searchField');

  readonly navItems = [
    { key: 'catalog', label: 'Catalogue des API', icon: 'grid' },
    { key: 'consumers', label: 'Consommateurs', icon: 'apps' },
    { key: 'favorites', label: 'Favoris', icon: 'bookmark' },
    { key: 'referential', label: 'Référentiel', icon: 'settings' },
  ] as const;

  readonly filters = [
    { key: 'all', label: 'Toutes les API' },
    { key: 'used', label: 'Avec consommateurs' },
    { key: 'unused', label: 'Sans consommateur' },
  ] as const;

  readonly title = computed(() => this.navItems.find(({ key }) => key === this.section())!.label);
  readonly favoriteCount = computed(() => this.favorites().size + this.consumerFavorites().size);

  readonly mapMode = signal(false);
  readonly selectedApi = signal('');
  readonly byConsumer = signal(false);
  readonly selectedConsumer = signal('');
  readonly mapConsumers = computed(() => {
    const names = new Set(this.filteredApis().flatMap(api => api.consumers.map(c => c.name)));
    const filter = this.criteria()['consumer'];
    return this.catalog.consumers.filter(c => names.has(c.name) && (!filter || filter === c.name));
  });
  readonly mapConsumer = computed(() =>
    this.mapConsumers().find(c => c.name === this.selectedConsumer()) ?? this.mapConsumers()[0]
  );
  readonly associatedApis = computed(() => {
    const consumer = this.mapConsumer();
    return this.filteredApis().filter(api => consumer?.apis.includes(api));
  });
  readonly criteria = signal<Record<string, string>>({});
  readonly filterCount = computed(() => Object.values(this.criteria()).filter(Boolean).length);
  readonly hasIllicocash = computed(() => this.catalog.consumers.some(c => c.name === 'illicocash'));
  readonly facets = computed(() => [
    { key: 'category', label: 'Domaine', values: (api: BankingApi) => [api.category] },
    { key: 'consumer', label: 'Consommateur', values: (api: BankingApi) => api.consumers.map(c => c.name) },
    { key: 'type', label: 'Type', values: (api: BankingApi) => [api.type] },
    { key: 'method', label: 'Méthode REST', values: (api: BankingApi) =>
      api.type === 'REST' ? api.versions.map(v => v.method) : [] },
    {
      key: 'environment', label: 'Environnement', values: (api: BankingApi) =>
        api.versions.flatMap(v => v.endpoints.map(e => e.environment))
    },
    { key: 'status', label: 'Statut de version', values: (api: BankingApi) => api.versions.map(v => v.status) },
    {
      key: 'documentation', label: 'Documentation', values: (api: BankingApi) =>
        [api.versions.some(v => v.request || v.responses?.length || v.soap?.input?.standard || v.soap?.input?.xml ||
          v.soap?.output?.standard || v.soap?.output?.xml || v.endpoints.some(e => e.url)) ? 'Disponible' : 'À renseigner']
    },
  ].map(facet => ({
    ...facet,
    options: [...new Set(this.catalog.allApis.flatMap(facet.values).filter((value): value is string => Boolean(value)))].sort((a, b) => collator.compare(french(a, facet.key), french(b, facet.key))),
  })));

  setCriterion(key: string, value: string): void {
    this.criteria.update(filters => ({ ...filters, [key]: value }));
    this.page.set(1);
  }

  private matchesFilters(api: BankingApi): boolean {
    const filters = this.criteria();
    const { method, status, environment } = filters;
    if (method || status || environment) {
      if (!api.versions.some(version =>
        (!method || method === version.method) &&
        (!status || status === version.status) &&
        (!environment || version.endpoints.some(endpoint => endpoint.environment === environment))
      )) return false;
    }
    return this.facets().every(facet =>
      !filters[facet.key] || facet.values(api).includes(filters[facet.key])
    );
  }

  private readonly apiSearch = computed(() => this.catalog.allApis.map((api) => ({
    api,
    text: searchable([api.name, api.description, api.category, api.type,
    ...api.versions.flatMap(v => [v.version, v.method, v.status, french(v.status, 'status'), v.soap?.input?.standard, v.soap?.output?.standard, ...v.endpoints.flatMap(e => [e.url, e.environment, french(e.environment, 'environment')])]),
    ...api.consumers.flatMap(({ name }) => [name, french(name, 'consumer')])].join(' ')),
  })));

  private readonly searchTerms = computed(() => searchable(this.query()).trim().split(/\s+/).filter(Boolean));

  readonly filteredApis = computed(() => {
    const terms = this.searchTerms();
    const filter = this.filter();
    const favorites = this.favorites();
    const favoritesOnly = this.section() === 'favorites';
    const matching = this.apiSearch()
      .filter(({ api, text }) =>
        this.matchesFilters(api) &&
        (!favoritesOnly || favorites.has(api.name)) &&
        (filter === 'all' || (filter === 'used') === Boolean(api.consumers.length)) &&
        terms.every((term) => text.includes(term)),
      )
      .map(({ api }) => api);

    return matching.sort((a, b) =>
      (this.ordering() === 'usage' ? b.consumers.length - a.consumers.length : 0) ||
      collator.compare(a.name, b.name),
    );
  });

  readonly mapApi = computed(() =>
    this.filteredApis().find(api => api.name === this.selectedApi()) ?? this.filteredApis()[0]
  );

  readonly visibleConsumers = computed(() => this.catalog.consumers.filter((consumer) => {
    if (this.section() === 'favorites' && !this.consumerFavorites().has(consumer.name)) return false;
    const text = searchable([consumer.name, consumer.description, french(consumer.description, 'description'), consumer.ecosystem, consumer.partner,
    consumer.department, consumer.category, consumer.status, consumer.integrationType, consumer.ownership,
    french(consumer.name, 'consumer'), french(consumer.ecosystem, 'ecosystem'), french(consumer.status, 'status'),
    french(consumer.integrationType, 'integrationType'), french(consumer.category, 'category'), ...consumer.domains, ...consumer.apis.map(api => api.name)].join(' '));
    return this.searchTerms().every((term) => text.includes(term));
  }));

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredApis().length / pageSize)));
  readonly pageStart = computed(() => (this.page() - 1) * pageSize);
  readonly entries = computed(() => this.filteredApis().slice(this.pageStart(), this.pageStart() + pageSize));

  constructor() {
    let previous = this.catalog.published();
    effect(() => {
      const next = this.catalog.published();
      if (next === previous) return;
      previous = next;
      untracked(() => {
        this.page.set(Math.min(this.page(), this.pageCount()));
        if (this.panel().detail()) this.panel().restoreRoute();
      });
    });
  }

  goTo(section: Section): void {
    this.section.set(section);
    this.favoriteTab.set('Tous');
    this.mapMode.set(false);
    this.byConsumer.set(false);
    this.resetFilters();
    window.scrollTo(0, 0);
  }

  browse(filter: ApiFilter = 'all'): void {
    this.resetFilters();
    this.setFilter(filter);
    this.searchField()?.nativeElement.focus({ preventScroll: true });
    this.searchField()?.nativeElement.closest('section')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  setQuery(value: string): void {
    this.query.set(value);
    this.page.set(1);
  }

  setFilter(filter: ApiFilter): void {
    this.filter.set(filter);
    this.page.set(1);
  }

  setOrdering(ordering: string): void {
    this.ordering.set(ordering);
    this.page.set(1);
  }

  resetFilters(): void {
    this.criteria.set({});
    this.setQuery('');
    this.setFilter('all');
  }

  changePage(offset: number): void {
    this.page.update((page) => Math.max(1, Math.min(this.pageCount(), page + offset)));
  }

  toggleFavorite(api: BankingApi | ConsumerProfile): void {
    const consumer = 'apis' in api;
    const favorites = consumer ? this.consumerFavorites : this.favorites;
    const next = new Set(favorites());
    const added = !next.delete(api.name);
    if (added) next.add(api.name);
    favorites.set(next);
    this.page.update((page) => Math.min(page, this.pageCount()));
    this.announcement.set(added ? `${api.name} ajouté aux favoris.` : `${api.name} retiré des favoris.`);
    try {
      localStorage.setItem(consumer ? consumerStorageKey : storageKey, JSON.stringify([...next]));
    } catch {
      // Favorites remain available for the current session.
    }
  }

  focusSearch(): void {
    this.searchField()?.nativeElement.focus();
  }

  handleShortcut(event: KeyboardEvent): void {
    if (this.section() === 'referential' || event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey ||
      this.panel().detail() ||
      (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))) {
      return;
    }
    event.preventDefault();
    this.focusSearch();
  }

  private readFavorites(key: string, items: { name: string }[]): Set<string> {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(saved)) {
        const names = new Set(saved);
        return new Set(items.map(({ name }) => name).filter((name) => names.has(name)));
      }
    } catch {
      // The catalog is usable when storage is unavailable.
    }
    return new Set();
  }
}
