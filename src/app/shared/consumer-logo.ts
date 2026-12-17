import { Component, computed, input, signal } from '@angular/core';
import { ApiConsumer } from '../models/api.model';

@Component({
  selector: 'app-consumer-logo',
  host: {
    class: 'consumer-logo',
    '[class.has-image]': 'image()',
    'aria-hidden': 'true',
  },
  template: `
    @if (image(); as src) {
      <img [src]="src" alt="" [attr.loading]="lazy() ? 'lazy' : 'eager'" (error)="failedImage.set(src)">
    } @else {
      {{ initials() }}
    }
  `,
})
export class ConsumerLogo {
  readonly consumer = input.required<ApiConsumer>();
  readonly lazy = input(false);
  readonly failedImage = signal<string | undefined>(undefined);
  readonly image = computed(() => {
    const src = this.consumer().image;
    return src === this.failedImage() ? undefined : src;
  });

  readonly initials = computed(() => this.consumer().name.split(/[\s-]+/).slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase()).join(''));
}
