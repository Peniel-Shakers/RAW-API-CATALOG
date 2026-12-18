import { FrenchPipe, french } from '../shared/french';
import {
  afterNextRender, ChangeDetectorRef, Component, computed, ElementRef, inject,
  input, OnDestroy, output, signal, viewChild,
} from '@angular/core';
import { ApiConsumer, BankingApi, ConsumerProfile } from '../models/api.model';
import { ApiCatalogService } from '../services/api-catalog.service';
import { ConsumerLogo } from '../shared/consumer-logo';
import { CopyButton, JsonBlock } from '../shared/request-data';
import { collator, searchable } from '../shared/search';

type Detail = { api: BankingApi } | { consumer: ConsumerProfile };

@Component({
  selector: 'app-catalog-details',
  imports: [FrenchPipe, ConsumerLogo, CopyButton, JsonBlock],
  templateUrl: './catalog-details.html',
  host: { '(window:popstate)': 'restoreRoute()' },
})
export class CatalogDetails implements OnDestroy {
  readonly directions = [
    { key: 'input', title: 'Message d’entrée' },
    { key: 'output', title: 'Message de sortie' },
  ] as const;
  responseLabel(body: unknown) {
    if (!body || typeof body !== 'object' || !('code' in body) || typeof body.code !== 'string') return '';
    const label = french(body.code, 'error');
    return label !== body.code ? label : '';
  }

  readonly locations: Record<string, string> = {
    headers: 'En-tête', path: 'Chemin', query: 'Requête', body: 'Corps',
  };

  readonly favorites = input.required<Set<string>>();
  readonly consumerFavorites = input.required<Set<string>>();
  readonly bookmark = output<BankingApi | ConsumerProfile>();
  readonly focusSearch = output<void>();
  readonly catalog = inject(ApiCatalogService);
  readonly details = signal<Detail[]>([]);
  readonly detail = computed(() => this.details().at(-1));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailDialog');
  private readonly dialogTitle = viewChild<ElementRef<HTMLElement>>('dialogTitle');
  private dialogTrigger: HTMLElement | null = null;
  private readonly detailTriggers: HTMLElement[] = [];
  private backdropListeners?: AbortController;

  private readonly changes = inject(ChangeDetectorRef);
  private readonly historyDialog = viewChild<ElementRef<HTMLDialogElement>>('historyDialog');
  readonly shareLink = signal('');
  private depth = 0;

  constructor() {
    afterNextRender(() => this.restoreRoute());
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
      { title: 'Uniquement chez ' + french(client.name, 'consumer'), items: client.apis.filter(api => !other.apis.includes(api)) },
      { title: 'Uniquement chez ' + french(other.name, 'consumer'), items: other.apis.filter(api => !client.apis.includes(api)) },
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
      this.focusSearch.emit();
    }
    this.dialogTrigger = null;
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
}
