import { FrenchPipe, french } from '../../shared/french';
import { isoDate } from '../../models/referential.model';
import { Pagination } from '../../shared/pagination';
import { Component, ElementRef, inject, computed, input, linkedSignal, output, signal } from '@angular/core';
import { BankingApi, ConsumerProfile } from '../../models/api.model';
import { ConsumerLogo } from '../../shared/consumer-logo';

const fields = {
  category: 'Catégorie', partner: 'Partenaire', status: 'Statut', domains: 'Domaine',
  integrationType: 'Intégration', ownership: 'Propriétaire',
} as const;

type Field = keyof typeof fields;
const keys = Object.keys(fields) as Field[];

@Component({
  selector: 'app-consumer-directory',
  imports: [FrenchPipe, ConsumerLogo, Pagination],
  templateUrl: './consumer-directory.html',
})
export class ConsumerDirectory {
  readonly profiles = input.required<ConsumerProfile[]>();
  readonly favorites = input.required<Set<string>>();
  readonly compact = input(false);
  readonly open = output<{ profile: ConsumerProfile; trigger: EventTarget | null; compare?: boolean }>();
  readonly inspect = output<{ api: BankingApi; trigger: EventTarget | null }>();
  readonly bookmark = output<ConsumerProfile>();
  readonly clear = output<void>();
  readonly modes = ['Grille', 'Tableau', 'Cartographie'];
  readonly mode = signal('Grille');
  readonly grouped = signal(false);
  readonly order = signal('name');
  readonly filters = signal<Partial<Record<Field, string>>>({});
  readonly selected = signal('');
  readonly hasDates = computed(() => this.profiles().some(client => client.lastUpdate));
  readonly facets = computed(() => keys.map(key => ({
    key, title: fields[key],
    options: [...new Set(this.profiles().flatMap(profile => this.values(profile, key)))].sort((a,b) => french(a,key).localeCompare(french(b,key), 'fr-FR')),
  })).filter(facet => facet.options.length || this.filters()[facet.key]));

  readonly visible = computed(() => {
    const filters = this.filters();
    const order = this.order();
    return this.profiles().filter(profile => keys.every(key => {
      const value = filters[key];
      return !value || this.values(profile, key).includes(value);
    })).sort((a, b) => {
      if (order === 'date') return isoDate(b.lastUpdate).localeCompare(isoDate(a.lastUpdate));
      if (order === 'apis' || order === 'domains') return b[order].length - a[order].length;
      return french(a.name, 'consumer').localeCompare(french(b.name, 'consumer'), 'fr-FR');
    });
  });
  readonly source = computed(() => {
    if (this.mode() === 'Cartographie') {
      return this.visible().find(c => c.name === this.selected()) ?? this.visible()[0];
    }
    return this.pageGroups()[0]?.items[0];
  });
  readonly groups = computed(() => {
    const groups = new Map<string, ConsumerProfile[]>();
    for (const profile of this.visible()) {
      const name = this.grouped() ? profile.ecosystem || profile.name : '';
      const group = groups.get(name) ?? [];
      group.push(profile);
      groups.set(name, group);
    }
    return Array.from(groups, ([name, items]) => ({
      name, items, count: new Set(items.flatMap(c => c.apis.map(api => api.name))).size,
    }));
  });

  private readonly host = inject(ElementRef<HTMLElement>);
  readonly pageSize = computed(() => this.grouped() ? 3 : 12);
  readonly total = computed(() => this.grouped() ? this.groups().length : this.visible().length);
  readonly page = linkedSignal({
    source: this.groups,
    computation: () => 1,
  });
  readonly pageGroups = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    const groups = this.groups();
    if (this.grouped()) return groups.slice(start, start + this.pageSize());
    return groups.map(group => ({ ...group, items: group.items.slice(start, start + this.pageSize()) }));
  });

  changePage(offset: number): void {
    const list = this.host.nativeElement.querySelector('.group-title, .consumer-grid, .client-table');
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
    this.page.update(page => Math.max(1, Math.min(Math.ceil(this.total() / this.pageSize()), page + offset)));
  }

  setFilter(key: Field, value: string): void {
    this.filters.update(filters => ({ ...filters, [key]: value }));
  }

  private values(profile: ConsumerProfile, key: Field): string[] {
    const value = profile[key];
    return Array.isArray(value) ? value : value ? [value] : [];
  }
}
