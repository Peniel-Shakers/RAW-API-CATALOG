import { Pagination, pageSize } from './pagination';
import { ConsumerDirectory, searchable } from './consumer-directory';
import { afterNextRender, ChangeDetectorRef, Component, computed, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { ApiConsumer, BankingApi, ConsumerProfile } from './models/api.model';
import { CopyButton, JsonBlock } from './request-data';
import { ConsumerLogo } from './consumer-logo';
import { ApiCatalogService } from './services/api-catalog.service';

type Section = 'catalog' | 'consumers' | 'favorites';
type ApiFilter = 'all' | 'used' | 'unused';
type Detail = { api: BankingApi } | { consumer: ConsumerProfile };

const consumerStorageKey = 'rawbank.catalog.consumerFavorites';
const storageKey = 'rawbank.catalog.favorites';
const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

@Component({
  selector: 'app-root',
  imports: [Pagination, ConsumerDirectory, ConsumerLogo, CopyButton, JsonBlock],
  templateUrl: './app.html',
  host: { '(window:popstate)': 'restoreRoute()', '(document:keydown)': 'handleShortcut($event)' },
})
export class App implements OnDestroy {
  private readonly changes = inject(ChangeDetectorRef);
  private readonly historyDialog = viewChild<ElementRef<HTMLDialogElement>>('historyDialog');
  readonly shareLink = signal('');
  private depth = 0;

  constructor() {
    afterNextRender(() => this.restoreRoute());
  }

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
  readonly details = signal<Detail[]>([]);
  readonly detail = computed(() => this.details().at(-1));
  readonly announcement = signal('');

  private readonly searchField = viewChild<ElementRef<HTMLInputElement>>('searchField');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailDialog');
  private readonly dialogTitle = viewChild<ElementRef<HTMLElement>>('dialogTitle');
  private dialogTrigger: HTMLElement | null = null;
  private readonly detailTriggers: HTMLElement[] = [];
  private backdropListeners?: AbortController;

  readonly navItems = [
    { key: 'catalog', label: 'Catalogue des API', icon: 'grid' },
    { key: 'consumers', label: 'Consommateurs', icon: 'apps' },
    { key: 'favorites', label: 'Favoris', icon: 'bookmark' },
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
  readonly facets = [
    { key: 'category', label: 'Domaine', values: (api: BankingApi) => [api.category] },
    { key: 'consumer', label: 'Consommateur', values: (api: BankingApi) => api.consumers.map(c => c.name) },
    { key: 'method', label: 'Méthode', values: (api: BankingApi) => api.versions.map(v => v.method) },
    {
      key: 'environment', label: 'Environnement', values: (api: BankingApi) =>
        api.versions.flatMap(v => v.endpoints.map(e => e.environment))
    },
    { key: 'status', label: 'Statut de version', values: (api: BankingApi) => api.versions.map(v => v.status) },
    {
      key: 'documentation', label: 'Documentation', values: (api: BankingApi) =>
        [api.versions.some(v => v.request || v.endpoints.some(e => e.url)) ? 'Disponible' : 'À renseigner']
    },
  ].map(facet => ({
    ...facet,
    options: [...new Set(this.catalog.allApis.flatMap(facet.values).filter((value): value is string => Boolean(value)))].sort(collator.compare),
  }));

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
    return this.facets.every(facet =>
      !filters[facet.key] || facet.values(api).includes(filters[facet.key])
    );
  }

  private readonly apiSearch = this.catalog.allApis.map((api) => ({
    api,
    text: searchable([api.name, api.description, api.category,
    ...api.versions.flatMap(v => [v.version, v.method, ...v.endpoints.map(e => e.url)]),
    ...api.consumers.map(({ name }) => name)].join(' ')),
  }));

  private readonly searchTerms = computed(() => searchable(this.query()).trim().split(/\s+/).filter(Boolean));

  readonly filteredApis = computed(() => {
    const terms = this.searchTerms();
    const filter = this.filter();
    const favorites = this.favorites();
    const favoritesOnly = this.section() === 'favorites';
    const matching = this.apiSearch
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
    const text = searchable([consumer.name, consumer.description, consumer.ecosystem, consumer.partner,
    consumer.department, consumer.category, ...consumer.domains, ...consumer.apis.map(api => api.name)].join(' '));
    return this.searchTerms().every((term) => text.includes(term));
  }));

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredApis().length / pageSize)));
  readonly pageStart = computed(() => (this.page() - 1) * pageSize);
  readonly entries = computed(() => this.filteredApis().slice(this.pageStart(), this.pageStart() + pageSize));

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

  openApi(api: BankingApi, trigger: EventTarget | null): void {
    if (this.activeClient()) {
      const clientView = {
        tab: this.clientTab(), query: this.apiQuery(), domain: this.apiDomain(),
        order: this.apiOrder(), comparison: this.comparisonName(),
      };
      history.replaceState({ ...history.state, clientView }, '');
    }
    this.openDetail({ api }, trigger);
  }

  readonly clientTab = signal('Vue d’ensemble');
  readonly apiQuery = signal('');
  readonly apiDomain = signal('');
  readonly apiOrder = signal('name');
  readonly comparisonName = signal('');
  readonly activeClient = computed(() => {
    const detail = this.detail();
    return detail && 'consumer' in detail ? detail.consumer : undefined;
  });
  readonly clientApis = computed(() => {
    const term = searchable(this.apiQuery().trim());
    return (this.activeClient()?.apis ?? []).filter(api =>
      (!this.apiDomain() || this.apiDomain() === api.category) &&
      searchable(api.name + ' ' + api.description).includes(term)
    ).sort((a, b) => (this.apiOrder() === 'usage' ? b.consumers.length - a.consumers.length : 0)
      || collator.compare(a.name, b.name));
  });
  readonly exclusiveCount = computed(() =>
    this.activeClient()?.apis.filter(api => api.consumers.length === 1).length ?? 0
  );
  readonly comparison = computed(() => {
    const client = this.activeClient();
    const other = this.catalog.consumers.find(c => c.name === this.comparisonName());
    if (!client || !other || client === other) return undefined;
    return [
      { title: 'API communes', items: client.apis.filter(api => other.apis.includes(api)) },
      { title: 'Uniquement chez ' + client.name, items: client.apis.filter(api => !other.apis.includes(api)) },
      { title: 'Uniquement chez ' + other.name, items: other.apis.filter(api => !client.apis.includes(api)) },
    ];
  });
  readonly shared = computed(() => {
    const client = this.activeClient();
    return this.catalog.consumers.filter(c => c !== client).map(c => ({
      client: c, count: c.apis.filter(api => client?.apis.includes(api)).length,
    })).filter(row => row.count).sort((a, b) => b.count - a.count);
  });

  showComparison(first: ConsumerProfile, second?: ConsumerProfile): void {
    this.clientTab.set('Comparer');
    this.comparisonName.set(second?.name ?? this.catalog.consumers.find(c => c !== first)?.name ?? '');
  }

  changeComparison(name: string): void {
    const client = this.catalog.consumers.find(c => c.name === name);
    if (!client) return;
    const previous = this.activeClient();
    if (name === this.comparisonName()) this.comparisonName.set(previous?.name ?? '');
    this.details.update(stack => [...stack.slice(0, -1), { consumer: client }]);
    history.replaceState({ ...history.state, paths: this.details().map(item => this.path(item)) },
      '', this.path({ consumer: client }));
    this.shareLink.set(location.href);
    this.apiQuery.set('');
    this.apiDomain.set('');
  }

  openConsumer(consumer: ApiConsumer, trigger: EventTarget | null, compare = false): void {
    this.apiQuery.set('');
    this.apiDomain.set('');
    this.apiOrder.set('name');
    this.clientTab.set('Vue d’ensemble');
    const profile = this.catalog.consumers.find(({ name }) => name === consumer.name);
    if (!profile) return;
    this.openDetail({ consumer: profile }, trigger);
    if (compare) this.showComparison(profile);
  }

  private path(detail: Detail): string {
    return 'api' in detail
      ? '#/catalogue/' + encodeURIComponent(detail.api.name)
      : '#/consommateurs/' + encodeURIComponent(detail.consumer.name);
  }

  private navigate(path: string): void {
    this.depth++;
    history.pushState({ depth: this.depth, paths: this.details().map(item => this.path(item)) }, '', path);
    this.shareLink.set(location.href);
  }

  showVersions(dialog: HTMLDialogElement): void {
    const detail = this.detail();
    if (!detail || !('api' in detail)) return;
    this.navigate(this.path(detail) + '/versions');
    dialog.showModal();
  }

  private resolve(path: string): Detail | undefined {
    const api = this.catalog.allApis.find(api => this.path({ api }) === path);
    if (api) return { api };
    const consumer = this.catalog.consumers.find(consumer => this.path({ consumer }) === path);
    return consumer ? { consumer } : undefined;
  }

  restoreRoute(): void {
    const path = location.hash;
    const versions = path.endsWith('/versions');
    const selected = this.resolve(path.replace(/\/versions$/, ''));
    const dialog = this.dialog().nativeElement;
    this.depth = history.state?.depth ?? 0;
    this.shareLink.set(location.href);
    const nested = this.historyDialog()?.nativeElement;
    if (nested?.open && !versions) nested.close();
    if (!selected) {
      if (dialog.open) dialog.close();
      return;
    }
    const previous = this.details().length;
    if (!dialog.open && !this.depth) {
      history.replaceState(null, '', location.pathname + location.search);
      this.details.set([selected]);
      this.navigate(this.path(selected));
      if (versions && 'api' in selected) this.navigate(path);
    }
    const paths: string[] = history.state?.paths ?? [];
    const stack = paths.slice(0, -1).map(path => this.resolve(path)).filter(item => !!item);
    if ('consumer' in selected) {
      const view = history.state?.clientView;
      this.clientTab.set(view?.tab ?? 'Vue d’ensemble');
      this.apiQuery.set(view?.query ?? '');
      this.apiDomain.set(view?.domain ?? '');
      this.apiOrder.set(view?.order ?? 'name');
      this.comparisonName.set(view?.comparison ?? '');
    }
    this.details.set([...stack, selected]);
    this.changes.detectChanges();
    if (!dialog.open) {
      dialog.showModal();
      this.preventBackdropScroll(dialog);
    }
    if (versions && 'api' in selected) {
      this.historyDialog()?.nativeElement.showModal();
    } else if (previous !== this.details().length) {
      const trigger = this.detailTriggers[this.details().length - 1];
      this.detailTriggers.length = this.details().length - 1;
      this.focusDetail(previous > this.details().length ? trigger?.id : undefined);
    }
  }

  backDetail(): void {
    history.back();
  }

  closeVersions(): void {
    if (this.depth) {
      history.back();
    } else {
      history.replaceState(null, '', location.hash.slice(0, -'/versions'.length));
      this.restoreRoute();
    }
  }

  closeDetail(): void {
    if (this.depth) {
      history.go(-this.depth);
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      this.dialog().nativeElement.close();
    }
  }

  closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target !== dialog) return;
    if (dialog === this.dialog().nativeElement) this.closeDetail();
    else this.closeVersions();
  }

  ngOnDestroy(): void {
    this.backdropListeners?.abort();
  }

  onDialogClose(): void {
    if (this.dialog().nativeElement.open) return;
    this.backdropListeners?.abort();
    this.details.set([]);
    this.detailTriggers.length = 0;
    if (this.dialogTrigger?.isConnected) {
      this.dialogTrigger.focus();
    } else {
      this.searchField()?.nativeElement.focus();
    }
    this.dialogTrigger = null;
  }

  handleShortcut(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey ||
      this.dialog().nativeElement.open ||
      (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))) {
      return;
    }
    event.preventDefault();
    this.searchField()?.nativeElement.focus();
  }

  private openDetail(detail: Detail, trigger: EventTarget | null): void {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) {
      this.dialogTrigger = trigger instanceof HTMLElement ? trigger : null;
      this.details.set([detail]);
      dialog.showModal();
      this.preventBackdropScroll(dialog);
    } else {
      if (trigger instanceof HTMLElement) this.detailTriggers.push(trigger);
      this.details.update((stack) => [...stack, detail]);
    }
    this.navigate(this.path(detail));
    this.focusDetail();
  }

  private preventBackdropScroll(dialog: HTMLDialogElement): void {
    this.backdropListeners?.abort();
    this.backdropListeners = new AbortController();
    const options = { passive: false, capture: true, signal: this.backdropListeners.signal };
    const preventScroll = (event: Event) => {
      if (event.target instanceof HTMLDialogElement) event.preventDefault();
    };
    dialog.ownerDocument.addEventListener('wheel', preventScroll, options);
    dialog.ownerDocument.addEventListener('touchmove', preventScroll, options);
  }

  private focusDetail(triggerId?: string): void {
    requestAnimationFrame(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open || this.historyDialog()?.nativeElement.open) return;
      const trigger = triggerId ? dialog.querySelector<HTMLElement>(`[id="${CSS.escape(triggerId)}"]`) : null;
      const target = trigger ?? this.dialogTitle()?.nativeElement;
      if (!trigger) dialog.querySelector('.detail-body')?.scrollTo(0, 0);
      target?.focus();
    });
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
