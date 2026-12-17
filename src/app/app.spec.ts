import { TestBed } from '@angular/core/testing';
import { App } from './app';
import data from './data/apis.json';
import { newestFirst } from './services/api-catalog.service';

describe('Catalogue Rawbank', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('displays the local catalog immediately', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toContain('Catalogue des API');
    expect(fixture.componentInstance.catalog.totalApis).toBe(data.apis.length);
    expect(fixture.componentInstance.catalog.consumers.some(({ name }) => name === 'illicocash')).toBe(true);
    expect(page.querySelectorAll('tbody tr')).toHaveLength(10);
  });

  it('orders version numbers numerically across major and minor releases', () => {
    const entries = ['v2.2', 'v10', 'v2.10'].map(version => ({ version }));
    expect(newestFirst(entries).map(item => item.version)).toEqual(['v10', 'v2.10', 'v2.2']);
  });

  it('renders versioned request details and clears both sections for undocumented APIs', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const page = fixture.nativeElement as HTMLElement;
    const api = {
      ...app.catalog.allApis[0],
      urls: [{ version: 'v1', link: '/v1/items' }],
      params: [{ version: 'v1', headers: { Accept: 'application/json' } }],
    };
    app.details.set([{ api }]);
    fixture.detectChanges();
    const history = page.querySelector<HTMLDialogElement>('.history-dialog')!;
    // jsdom lacks the native dialog methods.
    history.showModal ??= () => { history.open = true; };
    history.close ??= () => { history.open = false; };
    expect(history.open).toBe(false);
    page.querySelector<HTMLButtonElement>('.history-button')!.click();
    expect(history.open).toBe(true);
    expect(history.textContent).toContain('Paramètres par version');
    expect(history.textContent).toContain('En-têtes');
    history.querySelector<HTMLButtonElement>('.button-back')!.click();
    expect(history.open).toBe(false);
    expect(history.querySelector('.url-entry')?.textContent).toContain(api.urls[0].link);
    expect(page.querySelectorAll('.request-version[open]')).toHaveLength(1);
    app.details.set([{ api: { ...api, urls: [], params: [] } }]);
    fixture.detectChanges();
    expect(page.querySelectorAll('.history-dialog .detail-empty')).toHaveLength(2);
    expect(page.querySelector('.url-entry, .request-version')).toBeNull();
  });

  it('matches French descriptions without accents and combines search and usage filters', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;

    app.setQuery('creation client');
    expect(app.filteredApis().some((api) => api.name === 'createCustomer')).toBe(true);
    app.setFilter('unused');
    expect(app.filteredApis().length).toBeGreaterThan(0);
    expect(app.filteredApis().every((api) => api.consumers.length === 0)).toBe(true);
    expect(app.page()).toBe(1);
  });

  it('restores favorites and adjusts the list when a favorite is removed', () => {
    const app = TestBed.createComponent(App).componentInstance;
    const api = app.catalog.allApis[0];

    app.toggleFavorite(api);
    const restored = TestBed.createComponent(App).componentInstance;
    restored.section.set('favorites');
    expect(restored.filteredApis()).toEqual([api]);

    restored.toggleFavorite(api);
    expect(restored.filteredApis()).toEqual([]);
  });
});
