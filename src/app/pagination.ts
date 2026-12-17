import { Component, computed, input, output } from '@angular/core';

export const pageSize = 10;

@Component({
  selector: 'app-pagination',
  template: `
    <div class="pagination">
      <span aria-live="polite">
        @if (total()) {
          <strong>{{ pageStart() + 1 }}–{{ end() }}</strong> sur {{ total() }} {{ label() }}
        } @else {
          0 {{ label() }}
        }
      </span>
      @if (pageCount() > 1) {
        <div class="page-buttons" aria-label="Pagination">
          <button type="button" class="icon-button previous" [disabled]="page() === 1" aria-label="Page précédente" (click)="step.emit(-1)">
            <svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>
          </button>
          <span>Page {{ page() }} / {{ pageCount() }}</span>
          <button type="button" class="icon-button" [disabled]="page() === pageCount()" aria-label="Page suivante" (click)="step.emit(1)">
            <svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class Pagination {
  readonly total = input.required<number>();
  readonly page = input.required<number>();
  readonly label = input.required<string>();
  readonly step = output<number>();
  readonly size = input(pageSize);
  readonly pageStart = computed(() => (this.page() - 1) * this.size());
  readonly end = computed(() => Math.min(this.page() * this.size(), this.total()));
  readonly pageCount = computed(() => Math.ceil(this.total() / this.size()));
}
