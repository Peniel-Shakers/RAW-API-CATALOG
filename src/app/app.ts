import { Component, inject, OnInit } from '@angular/core';
import { ApiCatalogService } from './services/api-catalog.service';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.html'
})
export class App implements OnInit {

  readonly catalog = inject(ApiCatalogService);

  ngOnInit(): void {
    this.catalog.loadApis();
  }
}