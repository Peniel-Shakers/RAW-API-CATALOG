import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BankingApi } from '../models/api.model';

@Injectable({
    providedIn: 'root'
})
export class ApiCatalogService {

    private readonly http = inject(HttpClient);

    private readonly apis = signal<BankingApi[]>([]);
    private readonly loading = signal(false);
    private readonly error = signal<string | null>(null);

    readonly allApis = this.apis.asReadonly();
    readonly totalApis = computed(() => this.apis().length);
    readonly isLoading = this.loading.asReadonly();
    readonly loadError = this.error.asReadonly();

    loadApis(): void {
        this.loading.set(true);
        this.error.set(null);

        this.http.get<BankingApi[]>('/data/apis.json')
            .subscribe({
                next: (data) => {
                    this.apis.set(data);
                    this.loading.set(false);
                },
                error: () => {
                    this.error.set('Impossible de charger le catalogue API.');
                    this.loading.set(false);
                }
            });
    }

    getApiById(id: number): BankingApi | undefined {
        return this.apis().find(api => api.id === id);
    }
}