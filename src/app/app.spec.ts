import { TestBed } from '@angular/core/testing';
import { App } from './app';
import data from './data/apis.json';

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
    expect(page.querySelectorAll('tbody tr')).toHaveLength(8);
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
