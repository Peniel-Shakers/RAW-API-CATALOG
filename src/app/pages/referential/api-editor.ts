import { FrenchPipe } from '../../shared/french';
import { isoDate } from '../../models/referential.model';
import { Component, input, signal, ElementRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiRecord, methods, Repository } from '../../models/referential.model';
import { ApiParameters, ApiVersion } from '../../models/api.model';

@Component({
  selector: 'app-api-editor',
  imports: [FrenchPipe, FormsModule],
  templateUrl: './api-editor.html',
})
export class ApiEditor {
  readonly isoDate = isoDate;
  readonly api = input.required<ApiRecord>();
  readonly lists = input.required<Repository['nomenclatures']>();
  readonly methods = methods;
  readonly locations = [
    { key: 'headers', label: 'En-têtes' }, { key: 'path', label: 'Chemin' },
    { key: 'query', label: 'Requête' }, { key: 'body', label: 'Corps' },
  ] as const;
  readonly directions = [{ key: 'input', label: 'Entrée' }, { key: 'output', label: 'Sortie' }] as const;
  readonly json = (value: unknown) => JSON.stringify(value, null, 2);
  readonly page = input(0);
  readonly active = signal(0);
  readonly doc = signal('general');
  readonly codes = [200, 201, 202, 204, 400, 401, 403, 404, 409, 422, 500, 503];
  readonly Boolean = Boolean;
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  select(index: number, doc = 'general') {
    this.active.set(index);
    this.doc.set(doc);
    this.host.nativeElement.closest('.ref-form')?.scrollTo(0, 0);
  }

  private focusLast(selector: string) {
    requestAnimationFrame(() => {
      const fields = this.host.nativeElement.querySelectorAll<HTMLInputElement>('[data-version]:not([hidden]) ' + selector);
      fields.item(fields.length - 1)?.focus();
    });
  }

  addAddress(version: ApiVersion) {
    version.endpoints.push({ environment: null, url: '' });
    this.focusLast('[aria-label="URL"]');
  }

  duplicateVersion(version: ApiVersion) {
    return !!version.version.trim() && this.api().versions.some(other =>
      other !== version && other.version.trim().toLowerCase() === version.version.trim().toLowerCase());
  }

  checkXml(field: HTMLTextAreaElement) {
    const xml = field.value.trim();
    const invalid = xml && new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror');
    field.setCustomValidity(invalid ? 'XML invalide. Vérifiez les balises et les espaces de noms.' : '');
  }

  addField(req: ApiParameters) {
    (req.fields ??= []).push({ name: '', location: 'query', type: 'string', required: false });
    this.focusLast('[aria-label="Nom du champ"]');
  }

  addResponse(version: ApiVersion) {
    const responses = version.responses ??= [];
    const status = [200, 400, 500, ...this.codes].find(code => !responses.some(r => r.status === code));
    responses.push({ status, description: '' });
    this.focusLast('[aria-label="Code HTTP"]');
  }

  addMessage(version: ApiVersion, key: 'input' | 'output') {
    (version.soap ??= {})[key] = {};
  }

  add(original?: ApiVersion) {
    const api = this.api();
    const version: ApiVersion = original ? structuredClone(original) : {
      version: '', endpoints: [], changes: [],
    };
    version.version = '';
    if (api.type === 'REST') {
      version.method ??= 'GET';
      version.request ??= { fields: [], body: null };
      version.responses ??= [];
    } else {
      version.soap ??= { input: {}, output: {} };
    }
    if (original) {
      version.status = null;
      version.releaseDate = null;
      version.changes = [];
    }
    api.versions.unshift(version);
    this.select(0);
    this.focusLast('[placeholder=v1]');
  }

  removeVersion(index: number) {
    if (!confirm('Retirer cette version et sa documentation du formulaire ?')) return;
    this.api().versions.splice(index, 1);
    this.select(Math.max(0, Math.min(index, this.api().versions.length - 1)));
  }

  bodyMode(request: ApiParameters): string {
    if (request.body === null) return 'none';
    if (request.bodyRequired === undefined) return 'unknown';
    return request.bodyRequired ? 'required' : 'optional';
  }

  setBody(request: ApiParameters, selector: HTMLSelectElement) {
    const mode = selector.value;
    if (mode === 'none') {
      if ((request.body != null || request.fields?.some(f => f.location === 'body')) &&
          !confirm('Supprimer les champs et l’exemple du corps de requête ?')) {
        selector.value = this.bodyMode(request);
        return;
      }
      if (request.fields) request.fields = request.fields.filter(f => f.location !== 'body');
      request.body = null;
      delete request.bodyRequired;
    } else {
      if (request.body === null) delete request.body;
      if (mode === 'unknown') delete request.bodyRequired;
      else request.bodyRequired = mode === 'required';
    }
  }

  setExample(target: object, key: string, field: HTMLTextAreaElement, request = false) {
    try {
      const text = field.value.trim();
      if (text) {
        const parsed = JSON.parse(text);
        if (key !== 'body' && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))) {
          field.setCustomValidity('Un objet JSON est attendu.');
          return;
        }
        if (key === 'body' && parsed === null && request) {
          field.setCustomValidity('Pour une requête sans corps, choisissez « Absent ».');
          return;
        }
        Object.assign(target, { [key]: parsed });
      }
      else Reflect.deleteProperty(target, key);
      field.setCustomValidity('');
    } catch {
      field.setCustomValidity('JSON invalide');
    }
  }
}
