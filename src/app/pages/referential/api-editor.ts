import { isoDate } from '../../models/referential.model';
import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiRecord, methods, Repository } from '../../models/referential.model';
import { ApiParameters, ApiVersion } from '../../models/api.model';

@Component({
  selector: 'app-api-editor',
  imports: [FormsModule],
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
  readonly Boolean = Boolean;

  addField(req: ApiParameters) {
    (req.fields ??= []).push({ name: '', location: 'query', type: 'string', required: false });
  }

  addResponse(version: ApiVersion) {
    (version.responses ??= []).push({ status: 200, description: '' });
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
    api.versions.unshift(version);
  }

  removeVersion(index: number) {
    if (confirm('Retirer cette version et sa documentation du formulaire ?')) this.api().versions.splice(index, 1);
  }

  bodyMode(request: ApiParameters): string {
    if (request.body === null) return 'none';
    if (request.bodyRequired === undefined) return 'unknown';
    return request.bodyRequired ? 'required' : 'optional';
  }

  setBody(request: ApiParameters, mode: string) {
    if (mode === 'none') {
      request.body = null;
      delete request.bodyRequired;
    } else {
      if (request.body === null) delete request.body;
      if (mode === 'unknown') delete request.bodyRequired;
      else request.bodyRequired = mode === 'required';
    }
  }

  setExample(target: object, key: string, field: HTMLTextAreaElement) {
    try {
      const text = field.value.trim();
      if (text) Object.assign(target, { [key]: JSON.parse(text) });
      else Reflect.deleteProperty(target, key);
      field.setCustomValidity('');
    } catch {
      field.setCustomValidity('JSON invalide');
    }
  }
}
