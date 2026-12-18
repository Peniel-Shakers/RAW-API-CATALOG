import { Component, inject, OnDestroy } from '@angular/core';
import { ApiCatalogService } from './services/api-catalog.service';
import { ReferentialService } from './services/referential.service';
import { CatalogPage } from './pages/catalog/catalog-page';

@Component({
  selector: 'app-root',
  imports: [CatalogPage],
  templateUrl: './app.html',
})
export class App implements OnDestroy {
  readonly catalog = inject(ApiCatalogService);
  private readonly timer = window.setInterval(() => this.catalog.refresh(), 60000);

  constructor() {
    inject(ReferentialService);
    if (!this.catalog.published()) void this.catalog.refresh();
  }

  ngOnDestroy() { window.clearInterval(this.timer); }
}
