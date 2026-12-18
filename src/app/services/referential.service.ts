import { computed, inject, Injectable, signal } from '@angular/core';
import { get, update } from 'idb-keyval';
import { Draft, Repository, revision, listKeys, lists } from '../models/referential.model';
import { ApiCatalogService } from './api-catalog.service';
import { validate } from './validation';

interface Saved { draft: Draft | null; token: number }
const key = 'rawbank.draft.' + new URL('.', document.baseURI).pathname;

function records(data: Repository) {
  const result = new Map<string, unknown>();
  for (const api of data.apis) result.set('API · ' + api.name, api);
  for (const [id, client] of Object.entries(data.consumers)) result.set('Application · ' + id, client);
  for (const list of listKeys) result.set(lists[list], data.nomenclatures[list]);
  return result;
}

@Injectable({ providedIn: 'root' })
export class ReferentialService {
  readonly catalog = inject(ApiCatalogService);
  readonly published = computed(() => this.catalog.published()!);
  readonly draft = signal<Draft | null>(null);
  readonly data = computed(() => this.draft()?.data ?? this.published().data);
  readonly report = computed(() => validate(this.data()));
  readonly stale = computed(() => {
    const draft = this.draft();
    return draft && this.changes().length > 0 && revision(draft.base) !== revision(this.published().manifest);
  });
  readonly changes = computed(() => {
    const before = records(this.published().data);
    const after = records(this.data());
    return [...new Set([...before.keys(), ...after.keys()])].flatMap(name => {
      const oldValue = JSON.stringify(before.get(name), null, 2);
      const newValue = JSON.stringify(after.get(name), null, 2);
      if (oldValue === newValue) return [];
      const action = !oldValue ? 'Ajout' : !newValue ? 'Suppression' : 'Modification';
      return [{ name, action, oldValue, newValue }];
    });
  });
  readonly pending = signal(true);
  readonly status = signal('Ouverture du brouillon…');
  readonly undoStack = signal<(Draft | null)[]>([]);
  readonly redoStack = signal<(Draft | null)[]>([]);
  private token = 0;

  constructor() { void this.restore(); }

  async restore() {
    this.pending.set(true);
    try {
      const saved = await get<Saved>(key);
      this.token = saved?.token ?? 0;
      this.draft.set(saved?.draft ?? null);
      this.undoStack.set([]);
      this.redoStack.set([]);
      this.status.set(saved?.draft ? 'Brouillon restauré' : 'Référentiel publié');
    } catch {
      this.status.set('Stockage local indisponible. Exportez avant de fermer.');
    } finally {
      this.pending.set(false);
    }
  }

  snapshot(): Draft {
    return structuredClone((this.changes().length ? this.draft() : null) ?? {
      data: this.published().data, base: this.published().manifest, logos: {},
    });
  }

  async save(next: Draft | null, action: 'edit' | 'undo' | 'redo' | 'discard' = 'edit') {
    if (this.pending()) throw new Error('Enregistrement en cours.');
    const previous = this.draft();
    this.pending.set(true);
    let conflict = false;
    try {
      await update<Saved>(key, saved => {
        if ((saved?.token ?? 0) !== this.token) {
          conflict = true;
          throw new Error('Brouillon modifié dans un autre onglet.');
        }
        return { draft: next, token: this.token + 1 };
      });
      this.token++;
      this.status.set(next ? 'Brouillon sauvegardé' : 'Référentiel publié');
    } catch {
      if (conflict) throw new Error('Un autre onglet a modifié le brouillon. Rechargez le brouillon avant de continuer.');
      this.status.set('Sauvegarde locale indisponible. Exportez avant de fermer.');
      if (action === 'discard') throw new Error('Impossible de supprimer le brouillon enregistré.');
    } finally {
      this.pending.set(false);
    }
    if (action === 'discard') {
      this.undoStack.set([]);
      this.redoStack.set([]);
    } else if (action === 'undo') {
      this.undoStack.update(items => items.slice(0, -1));
      this.redoStack.update(items => [...items, previous]);
    } else {
      this.undoStack.update(items => [...items.slice(-19), previous]);
      this.redoStack.update(items => action === 'redo' ? items.slice(0, -1) : []);
    }
    this.draft.set(next);
  }
}
