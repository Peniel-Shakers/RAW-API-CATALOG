import { FrenchPipe, french } from '../../shared/french';
import { Component, computed, ElementRef, inject, linkedSignal, OnDestroy, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiConsumer } from '../../models/api.model';
import { ApiRecord, Draft, fileKeys, listKeys, lists, ListKey, revision } from '../../models/referential.model';
import { ReferentialService } from '../../services/referential.service';
import { validate } from '../../services/validation';
import { searchable } from '../../shared/search';
import { Pagination, pageSize } from '../../shared/pagination';
import { ApiEditor } from './api-editor';
import { ConsumerEditor } from './consumer-editor';
import { download, exportBundle, importBundle, logoPath } from '../../services/transfer';

@Component({
  selector: 'app-referential',
  imports: [FrenchPipe, FormsModule, Pagination, ApiEditor, ConsumerEditor],
  templateUrl: './referential.html',
})
export class Referential implements OnDestroy {
  readonly store = inject(ReferentialService);
  readonly tabs = ['Vue d’ensemble', 'API', 'Consommateurs', 'Nomenclatures', 'Import / Export'];
  readonly tab = signal(0);
  readonly search = signal('');
  readonly fileKeys = fileKeys;
  readonly lists = lists;
  readonly listKeys = listKeys;
  readonly listKey = signal<ListKey>('domains');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  readonly clients = computed(() => Object.entries(this.store.data().consumers));
  readonly rows = computed(() => {
    const data = this.store.data();
    const items = this.tab() === 1
      ? data.apis.map(a => ({ id: a.name, name: a.name, info: a.type + ' · ' + a.category }))
      : this.clients().map(([id,c]) => ({ id, name: c.name, info: french(c.ecosystem || id, 'ecosystem') }));
    return items.filter(row => searchable(row.name + ' ' + french(row.name, 'consumer') + ' ' + row.info).includes(searchable(this.search())));
  });
  readonly page = linkedSignal<number, number>({
    source: () => this.rows().length,
    computation: (total, previous) => Math.min(previous?.value ?? 1, Math.max(1, Math.ceil(total / pageSize))),
  });
  readonly issues = computed(() => [
    ...this.store.report().errors.map(text => ({ text, error: true })),
    ...this.store.report().warnings.map(text => ({ text, error: false })),
  ]);
  readonly issuePage = linkedSignal({ source: this.issues, computation: () => 1 });
  readonly visibleIssues = computed(() => this.issues().slice((this.issuePage()-1)*pageSize, this.issuePage()*pageSize));
  readonly entries = computed(() => this.rows().slice((this.page()-1)*pageSize, this.page()*pageSize));
  readonly totals = computed(() => this.store.data().apis.reduce((n,a) => n + a.consumers.length, 0));

  working?: Draft;
  api?: ApiRecord;
  client?: ApiConsumer;
  original = '';
  preview = '';
  readonly editorPage = signal(0);
  readonly apiEditor = viewChild(ApiEditor);
  selectedOnly = false;

  openPage(page: number) {
    this.editorPage.set(page);
    this.dialog().nativeElement.querySelector('.ref-form')?.scrollTo(0, 0);
  }

  checkForm(form: HTMLFormElement) {
    const invalid = form.querySelector<HTMLInputElement>('input:invalid, textarea:invalid, select:invalid, [aria-invalid=true]');
    if (!invalid) { void this.save(); return; }
    const version = invalid.closest<HTMLElement>('[data-version]');
    this.openPage(version ? 1 : 0);
    if (version) this.apiEditor()?.select(+version.dataset['version']!, invalid.closest<HTMLElement>('[data-doc]')?.dataset['doc'] ?? 'general');
    const validity = invalid.validity;
    const message = validity.customError ? invalid.validationMessage
      : validity.valueMissing ? 'Renseignez le champ obligatoire.'
      : validity.rangeOverflow || validity.rangeUnderflow || validity.stepMismatch ? 'Saisissez un code HTTP entier de 100 à 599.'
      : validity.badInput ? 'Vérifiez le format de la valeur saisie.'
      : 'Cette version existe déjà.';
    this.error.set(message);
    requestAnimationFrame(() => {
      invalid.focus();
      invalid.scrollIntoView({ block: 'center' });

    });
  }

  relationSearch = '';
  relations: { id: string; name: string; checked: boolean }[] = [];
  private editingRevision = '';

  async run(task: () => Promise<void>) {
    if (this.busy() || this.store.pending()) return;
    this.busy.set(true);
    this.error.set('');
    try { await task(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Opération impossible.'); }
    finally { this.busy.set(false); }
  }

  switchTab(index: number) {
    if (this.tab() === index) return;
    this.tab.set(index);
    this.page.set(1);
    this.search.set('');
    this.error.set('');
  }

  edit(id = '', duplicate = false) {
    this.error.set('');
    this.original = duplicate ? '' : id;
    this.working = this.store.snapshot();
    this.editingRevision = revision(this.working.base);
    const { apis, consumers } = this.working.data;
    this.api = undefined;
    this.client = undefined;
    this.editorPage.set(0);
    this.selectedOnly = false;
    this.relationSearch = '';
    if (this.tab() === 1) {
      const existing = apis.find(a => a.name === id);
      this.api = existing ? structuredClone(existing) : {
        name: '', category: '', description: '', type: 'REST', consumers: [], versions: [],
      };
      if (duplicate) this.api.name += 'Copie';
      this.relations = Object.entries(consumers).map(([key,c]) => ({
        id: key, name: c.name, checked: this.api!.consumers.some(ref => ref.name === key),
      }));
    } else {
      this.client = id ? structuredClone(consumers[id]) : { name: '' };
      this.client.contacts ??= {};
      if (duplicate) this.client.name += ' (copie)';
      this.relations = apis.map(a => ({
        id: a.name, name: a.name, checked: a.consumers.some(ref => ref.name === id),
      }));
      this.previewLogo();
    }
    const dialog = this.dialog().nativeElement;
    dialog.showModal();
    requestAnimationFrame(() => dialog.querySelector<HTMLInputElement>('.ref-form input[required]')?.focus({ preventScroll: true }));
  }

  array(files: FileList | null) { return Array.from(files ?? []); }
  selectedCount() { return this.relations.filter(row => row.checked).length; }
  cancel() {
    if (!this.busy() && confirm('Fermer sans enregistrer cette fiche ?')) {
      this.error.set('');
      this.dialog().nativeElement.close();
    }
  }

  matches(value: string) { return searchable(value + ' ' + french(value, 'consumer')).includes(searchable(this.relationSearch)); }

  private previewLogo() {
    if (this.preview) URL.revokeObjectURL(this.preview);
    const file = this.working?.logos[this.client?.image ?? ''];
    this.preview = file ? URL.createObjectURL(file) : '';
  }

  ngOnDestroy() { if (this.preview) URL.revokeObjectURL(this.preview); }

  logo(file?: File) {
    return this.run(async () => {
      if (file) {
        const path = await logoPath(file);
        this.working!.logos[path] = file;
        this.client!.image = path;
      } else {
        delete this.client!.image;
      }
      this.previewLogo();
    });
  }

  save() {
    return this.run(async () => {
      if (!this.store.draft() && revision(this.store.published().manifest) !== this.editingRevision) {
        throw new Error('Le catalogue a changé. Rouvrez la fiche pour intégrer la publication.');
      }
      const draft = structuredClone(this.working!);
      const { apis, consumers } = draft.data;
      const selected = this.relations.filter(row => row.checked);
      if (this.api) {
        const api = structuredClone(this.api);
        api.name = api.name.trim();
        api.consumers = selected.map(row => ({ name: row.id }));
        const index = apis.findIndex(a => a.name === this.original);
        if (index < 0) apis.push(api);
        else apis[index] = api;
      } else {
        const client = structuredClone(this.client!);
        client.name = client.name.trim();
        const key = this.original || client.name.toUpperCase();
        if (!this.original && (key in consumers)) throw new Error('Identifiant consommateur déjà utilisé.');
        consumers[key] = client;
        const names = new Set(selected.map(row => row.id));
        for (const api of apis) {
          const linked = api.consumers.some(c => c.name === key);
          if (names.has(api.name) && !linked) api.consumers.push({ name: key });
          if (!names.has(api.name) && linked) api.consumers = api.consumers.filter(c => c.name !== key);
        }
      }
      await this.commit(draft);
      this.dialog().nativeElement.close();
    });
  }

  private async commit(draft: Draft) {
    const report = validate(draft.data);
    if (report.errors.length) throw new Error(report.errors.slice(0, 4).join(' · '));
    await this.store.save(draft);
  }

  remove(id: string) {
    const draft = this.store.snapshot();
    const data = draft.data;
    const api = this.tab() === 1 ? data.apis.find(a => a.name === id) : undefined;
    const impact = api ? api.consumers.map(c => french(data.consumers[c.name].name, 'consumer'))
      : data.apis.filter(a => a.consumers.some(c => c.name === id)).map(a => a.name);
    if (!confirm('Supprimer « ' + (api?.name ?? french(data.consumers[id].name, 'consumer')) + ' » du brouillon ?\n' +
      impact.length + (impact.length > 1 ? ' associations' : ' association') + ' à retirer\n' + impact.join(', '))) return;
    if (api) data.apis = data.apis.filter(a => a !== api);
    else {
      delete data.consumers[id];
      for (const entry of data.apis) entry.consumers = entry.consumers.filter(c => c.name !== id);
    }
    return this.run(() => this.commit(draft));
  }

  changeList(old: string, value: string | null) {
    const key = this.listKey();
    const draft = this.store.snapshot();
    const { apis, consumers, nomenclatures } = draft.data;
    const next = value?.trim();
    if (value !== null && !next) { this.error.set('Saisissez un libellé.'); return; }
    if (value === null && !confirm('Supprimer « ' + old + ' » ? Les valeurs utilisées sont protégées.')) return;
    const list = nomenclatures[key];
    if (next && list.some(entry => entry !== old && searchable(french(entry, key)) === searchable(french(next, key)))) {
      this.error.set('Ce libellé existe déjà dans la liste.');
      return;
    }
    if (!old) list.push(next!);
    else if (!next) list.splice(list.indexOf(old), 1);
    else {
      list[list.indexOf(old)] = next;
      for (const api of apis) {
        if (key === 'domains' && api.category === old) api.category = next;
        for (const v of api.versions) {
          if (key === 'statuses' && v.status === old) v.status = next;
          if (key === 'environments') for (const e of v.endpoints) if (e.environment === old) e.environment = next;
        }
      }
      if (key !== 'domains' && key !== 'environments') {
        const field = key === 'statuses' ? 'status' : key;
        for (const c of Object.values(consumers)) if (c[field] === old) c[field] = next;
      }
    }
    return this.run(() => this.commit(draft));
  }

  discard() {
    if (confirm('Abandonner le brouillon et son historique local ?')) {
      void this.run(() => this.store.save(null, 'discard'));
    }
  }

  importFiles(files: File[]) {
    if (!files.length) return;
    return this.run(async () => {
      const draft = await importBundle(files, this.store.snapshot());
      if (confirm('Appliquer les fichiers au brouillon ? Vous pourrez annuler cette opération.')) {
        await this.commit(draft);
        this.switchTab(0);
      }
    });
  }

  export(kind: string) {
    return this.run(async () => {
      const published = this.store.published();
      const candidate = this.store.snapshot();
      if (kind !== 'backup' && kind !== 'draft') {
        if (!await this.store.catalog.refresh()) throw new Error('Impossible de vérifier la version publiée.');
        if (revision(candidate.base) !== revision(this.store.published().manifest)) {
          throw new Error('Version obsolète. Sauvegardez votre brouillon puis repartez de la publication actuelle.');
        }
      }
      const source = kind === 'backup' ? { ...published, base: published.manifest, logos: {} } : candidate;
      const result = await exportBundle(source, kind);
      download(result.name, result.blob);
    });
  }

  undo() { void this.run(() => this.store.save(this.store.undoStack().at(-1)!, 'undo')); }
  redo() { void this.run(() => this.store.save(this.store.redoStack().at(-1)!, 'redo')); }
}
