import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { CatalogPage } from './pages/catalog/catalog-page';
import { By } from '@angular/platform-browser';
import data from '../../public/data/apis.json';
import consumers from '../../public/data/consumers.json';
import nomenclatures from '../../public/data/nomenclatures.json';
import manifest from '../../public/data/manifest.json';
import { Repository } from './models/referential.model';
import { ApiCatalogService, newestFirst } from './services/api-catalog.service';

describe('Catalogue Rawbank', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.inject(ApiCatalogService).published.set({
      manifest, data: { ...data, consumers, nomenclatures } as Repository,
    });
  });

  it('displays the local catalog immediately', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toContain('Catalogue des API');
    const directory: CatalogPage = fixture.debugElement.query(By.directive(CatalogPage)).componentInstance;
    expect(directory.catalog.totalApis).toBe(data.apis.length);
    expect(directory.catalog.consumers.some(({ name }) => name === 'illicocash')).toBe(true);
    expect(page.querySelectorAll('tbody tr')).toHaveLength(10);
  });

  it('orders version numbers numerically across major and minor releases', () => {
    const entries = ['v2.2', 'v10', 'v2.10'].map(version => ({ version }));
    expect(newestFirst(entries).map(item => item.version)).toEqual(['v10', 'v2.10', 'v2.2']);
  });

  it('renders versioned request details and clears both sections for undocumented APIs', () => {
    const fixture = TestBed.createComponent(CatalogPage);
    const app = fixture.componentInstance;
    const page = fixture.nativeElement as HTMLElement;
    const api = {
      ...app.catalog.allApis[0],
      type: 'REST' as const,
      versions: [{
        version: 'v1', method: 'GET', endpoints: [{ url: '/v1/items' }],
        request: { headers: { Accept: 'application/json' } },
      }],
    };
    fixture.detectChanges();
    app.panel().details.set([{ api }]);
    fixture.detectChanges();
    const history = page.querySelector<HTMLDialogElement>('.history-dialog')!;
    expect(history.textContent).toContain('Paramètres par version');
    expect(history.textContent).toContain('En-têtes');
    expect(history.querySelector('.url-entry')?.textContent).toContain(api.versions[0].endpoints[0].url);
    expect(page.querySelectorAll('.request-version[open]')).toHaveLength(1);
    app.panel().details.set([{ api: { ...api, versions: [] } }]);
    fixture.detectChanges();
    expect(page.querySelectorAll('.history-dialog .detail-empty')).toHaveLength(2);
    expect(page.querySelector('.url-entry, .request-version')).toBeNull();
  });

  it('renders ISO references and XML independently as inert text', () => {
    const fixture = TestBed.createComponent(CatalogPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const xml = '<Envelope><Body><Result>Accepté</Result></Body></Envelope>';
    fixture.componentInstance.panel().details.set([{ api: {
      ...fixture.componentInstance.catalog.allApis[0],
      type: 'SOAP',
      versions: [{
        version: 'v1', endpoints: [],
        soap: {
          input: { standard: 'ISO 20022 · pain.001' },
          output: { standard: 'ISO 20022 · pain.002', xml },
        },
      }],
    } }]);
    fixture.detectChanges();
    expect(page.querySelectorAll('.standard')).toHaveLength(2);
    expect(page.querySelector('.xml-sample code')?.textContent).toBe(xml);
    expect(page.querySelector('.xml-sample envelope')).toBeNull();
    expect(page.querySelector('.request-version')?.textContent).not.toContain('Réponses HTTP');
  });

  it('matches French descriptions without accents and combines search and usage filters', () => {
    const fixture = TestBed.createComponent(CatalogPage);
    const app = fixture.componentInstance;

    app.setQuery('creation client');
    expect(app.filteredApis().some((api) => api.name === 'createCustomer')).toBe(true);
    app.setFilter('unused');
    expect(app.filteredApis().length).toBeGreaterThan(0);
    expect(app.filteredApis().every((api) => api.consumers.length === 0)).toBe(true);
    expect(app.page()).toBe(1);
  });

  it('combines domain and consumer filters in both directions of the map', () => {
    const app = TestBed.createComponent(CatalogPage).componentInstance;
    const linked = app.catalog.usedApis[0];
    const consumer = linked.consumers[0];
    app.setCriterion('category', linked.category);
    app.setCriterion('consumer', consumer.name);
    expect(app.mapConsumer().name).toBe(consumer.name);
    expect(app.associatedApis()).toContain(linked);
    expect(app.associatedApis().every(api => api.category === linked.category)).toBe(true);
    app.resetFilters();
    expect(app.mapConsumers()).toHaveLength(app.catalog.consumers.length);
  });

  it('partitions every pair of applications by API name', () => {
    const fixture = TestBed.createComponent(CatalogPage);
    fixture.detectChanges();
    const app = fixture.componentInstance;
    const clients = app.catalog.consumers;
    for (const [index, consumer] of clients.entries()) {
      app.panel().details.set([{ consumer }]);
      for (const other of clients.slice(index + 1)) {
        app.panel().showComparison(consumer, other);
        const [shared, left, right] = app.panel().comparison()!;
        const names = new Set(other.apis.map(api => api.name));
        expect(shared.items).toEqual(consumer.apis.filter(api => names.has(api.name)));
        expect(shared.items.length + left.items.length).toBe(consumer.apis.length);
        expect(shared.items.length + right.items.length).toBe(other.apis.length);
        expect(new Set([...shared.items, ...left.items, ...right.items])).toEqual(
          new Set([...consumer.apis, ...other.apis])
        );
      }
    }
  });

  it('stores API and application favorites independently', () => {
    const app = TestBed.createComponent(CatalogPage).componentInstance;
    const consumer = app.catalog.consumers[0];
    app.toggleFavorite(consumer);
    app.toggleFavorite(consumer.apis[0]);
    const restored = TestBed.createComponent(CatalogPage).componentInstance;
    restored.section.set('favorites');
    expect(restored.favoriteCount()).toBe(2);
    expect(restored.visibleConsumers()).toEqual([consumer]);
    restored.toggleFavorite(consumer);
    expect(restored.filteredApis()).toEqual([consumer.apis[0]]);
  });

  it('restores favorites and adjusts the list when a favorite is removed', () => {
    const app = TestBed.createComponent(CatalogPage).componentInstance;
    const api = app.catalog.allApis[0];

    app.toggleFavorite(api);
    const restored = TestBed.createComponent(CatalogPage).componentInstance;
    restored.section.set('favorites');
    expect(restored.filteredApis()).toEqual([api]);

    restored.toggleFavorite(api);
    expect(restored.filteredApis()).toEqual([]);
  });
});
