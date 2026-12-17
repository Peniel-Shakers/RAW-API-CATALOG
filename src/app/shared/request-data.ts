import { Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'app-copy',
  template: '<button type="button" class="copy" aria-live="polite" (click)="copy()">{{ feedback() || label() }}</button>',
})
export class CopyButton {
  readonly value = input.required<string>();
  readonly label = input('Copier');
  readonly feedback = signal('');
  private timer?: number;

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.value());
      this.feedback.set('Copié');
    } catch {
      this.feedback.set('Copie impossible');
    }
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.feedback.set(''), 2000);
  }
}

@Component({
  selector: 'app-json',
  imports: [CopyButton],
  template: `
    <app-copy [value]="text()" />
    <pre><code>@for (token of tokens(); track $index) {<span [class]="token.kind">{{ token.value }}</span>}</code></pre>
  `,
})
export class JsonBlock {
  readonly data = input.required<unknown>();
  readonly text = computed(() => JSON.stringify(this.data(), null, 2));
  readonly tokens = computed(() => {
    const pattern = /"(?:\\.|[^"\\])*"(?=:)|"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|true|false|null|[\s{}:,\[\]]+/gi;
    return Array.from(this.text().matchAll(pattern), match => {
      const value = match[0];
      let kind = '';
      if (value.startsWith('"')) {
        kind = this.text()[match.index + value.length] === ':' ? 'key' : 'string';
      } else if (/[\w-]/.test(value)) {
        kind = 'literal';
      }
      return { value, kind };
    });
  });
}
