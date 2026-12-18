import { TestBed } from '@angular/core/testing';
import { ApiEditor } from './api-editor';
import { ApiVersion } from '../../models/api.model';
import { ApiRecord } from '../../models/referential.model';

describe('Éditeur de versions', () => {
  function editorWith(version: ApiVersion) {
    const fixture = TestBed.createComponent(ApiEditor);
    const api: ApiRecord = {
      name: 'Test', category: '', description: '', consumers: [],
      type: version.soap ? 'SOAP' : 'REST', versions: [version],
    };
    fixture.componentRef.setInput('api', api);
    fixture.componentRef.setInput('lists', { domains: [], environments: [], statuses: [] });
    return fixture.componentInstance;
  }

  it('duplique la documentation sans reprendre la publication ni modifier la source', () => {
    const original = {
      version: 'v1', endpoints: [], status: 'ACTIVE', releaseDate: '2026-01-01',
      changes: ['Création'], soap: { input: { standard: 'pain.001' } },
    };
    const editor = editorWith(original);
    editor.add(original);
    const copy = editor.api().versions[0];
    expect(copy.status).toBeNull();
    expect(copy.releaseDate).toBeNull();
    expect(copy.changes).toEqual([]);
    expect(copy.soap).toEqual(original.soap);
    copy.soap!.input!.standard = 'pain.002';
    expect(original.soap.input.standard).toBe('pain.001');
    copy.version = ' V1 ';
    expect(editor.duplicateVersion(copy)).toBe(true);
  });

  it('préserve le dernier exemple valide et refuse un en-tête qui ne forme pas un objet', () => {
    const editor = editorWith({ version: 'v1', endpoints: [] });
    const field = document.createElement('textarea');
    const request = { headers: { Accept: 'application/json' } };
    for (const invalid of ['{', '[]', 'null']) {
      field.value = invalid;
      editor.setExample(request, 'headers', field, true);
      expect(field.checkValidity()).toBe(false);
      expect(request.headers.Accept).toBe('application/json');
    }
    field.value = '{}';
    editor.setExample(request, 'headers', field, true);
    expect(field.checkValidity()).toBe(true);
    expect(request.headers).toEqual({});
  });

  it('accepte un standard sans XML et détecte les balises non fermées', () => {
    const editor = editorWith({ version: 'v1', endpoints: [], soap: {} });
    const field = document.createElement('textarea');
    for (const value of ['<Document>', '<Document/>', '']) {
      field.value = value;
      editor.checkXml(field);
      expect(field.checkValidity()).toBe(value !== '<Document>');
    }
  });
});
