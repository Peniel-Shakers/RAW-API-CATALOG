import { Component, computed, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { ApiConsumer, BankingApi, ConsumerProfile } from './models/api.model';
import { JsonPipe } from '@angular/common';
import { ConsumerLogo } from './consumer-logo';
import { ApiCatalogService } from './services/api-catalog.service';

type Section = 'catalog' | 'consumers' | 'favorites';
type ApiFilter = 'all' | 'used' | 'unused';
type Detail = { api: BankingApi } | { consumer: ConsumerProfile };

const pageSize = 10;
const storageKey = 'rawbank.catalog.favorites';
const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

function searchable(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

@Component({
  selector: 'app-root',
  imports: [ConsumerLogo, JsonPipe],
  templateUrl: './app.html',
  host: { '(document:keydown)': 'handleShortcut($event)' },
})
export class App implements OnDestroy {
  readonly catalog = inject(ApiCatalogService);
  readonly section = signal<Section>('catalog');
  readonly query = signal('');
  readonly filter = signal<ApiFilter>('all');
  readonly ordering = signal('usage');
  readonly page = signal(1);
  readonly favorites = signal(this.readFavorites());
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
  readonly favoriteCount = computed(() => this.favorites().size);

  private readonly apiSearch = this.catalog.allApis.map((api) => ({
    api,
    text: searchable([api.name, api.description, ...api.consumers.map(({ name }) => name)].join(' ')),
  }));

  private readonly searchTerms = computed(() => searchable(this.query()).trim().split(/\s+/).filter(Boolean));

  readonly filteredApis = computed(() => {
    const terms = this.searchTerms();
    const filter = this.filter();
    const favorites = this.favorites();
    const favoritesOnly = this.section() === 'favorites';
    const matching = this.apiSearch
      .filter(({ api, text }) =>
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

  readonly visibleConsumers = computed(() => this.catalog.consumers.filter((consumer) => {
    const text = searchable([consumer.name, consumer.description ?? ''].join(' '));
    return this.searchTerms().every((term) => text.includes(term));
  }));

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredApis().length / pageSize)));
  readonly pageStart = computed(() => (this.page() - 1) * pageSize);
  readonly entries = computed(() => this.filteredApis().slice(this.pageStart(), this.pageStart() + pageSize));

  goTo(section: Section): void {
    this.section.set(section);
    this.resetFilters();
    window.scrollTo(0, 0);
  }

  browse(filter: ApiFilter = 'all'): void {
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
    this.setQuery('');
    this.setFilter('all');
  }

  changePage(offset: number): void {
    this.page.update((page) => Math.max(1, Math.min(this.pageCount(), page + offset)));
  }

  toggleFavorite(api: BankingApi): void {
    const next = new Set(this.favorites());
    const added = !next.delete(api.name);
    if (added) next.add(api.name);
    this.favorites.set(next);
    this.page.update((page) => Math.min(page, this.pageCount()));
    this.announcement.set(added ? `${api.name} ajouté aux favoris.` : `${api.name} retiré des favoris.`);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]));
    } catch {
      // Favorites remain available for the current session.
    }
  }

  openApi(api: BankingApi, trigger: EventTarget | null): void {
    this.openDetail({ api }, trigger);
  }

  openConsumer(consumer: ApiConsumer, trigger: EventTarget | null): void {
    const profile = this.catalog.consumers.find(({ name }) => name === consumer.name);
    if (profile) this.openDetail({ consumer: profile }, trigger);
  }

  backDetail(): void {
    this.details.update((stack) => stack.slice(0, -1));
    const trigger = this.detailTriggers.pop();
    this.focusDetail(trigger?.id);
  }

  closeDetail(): void {
    this.dialog().nativeElement.close();
  }

  closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) dialog.close();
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
      if (!dialog.open) return;
      const trigger = triggerId ? dialog.querySelector<HTMLElement>(`[id="${CSS.escape(triggerId)}"]`) : null;
      const target = trigger ?? this.dialogTitle()?.nativeElement;
      if (!trigger) dialog.querySelector('.detail-body')?.scrollTo(0, 0);
      target?.focus();
    });
  }

  private readFavorites(): Set<string> {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (Array.isArray(saved)) {
        const names = new Set(saved);
        return new Set(this.catalog.allApis.map(({ name }) => name).filter((name) => names.has(name)));
      }
    } catch {
      // The catalog is usable when storage is unavailable.
    }
    return new Set();
  }
}
