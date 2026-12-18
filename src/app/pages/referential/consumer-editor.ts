import { FrenchPipe } from '../../shared/french';
import { isoDate } from '../../models/referential.model';
import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiConsumer } from '../../models/api.model';
import { lists, Repository } from '../../models/referential.model';

@Component({
  selector: 'app-consumer-editor',
  imports: [FrenchPipe, FormsModule],
  template: `
    @let client = profile();
    <section [hidden]="page() !== 0">
    <div class="edit-logo">
      @if (client.image) {
        <img class="ref-logo" [src]="preview() || client.image" alt="Logo">
      } @else {
        <span class="metric-icon metric-gold"><svg class="icon" aria-hidden="true"><use href="#i-apps"/></svg></span>
      }
      <label>Logo PNG, JPEG ou WebP · 2 Mo maximum
        <input #file type="file" accept="image/png,image/jpeg,image/webp"
          (change)="file.files?.length && upload.emit(file.files![0]); file.value = ''">
      </label>
      @if (client.image) { <button type="button" class="danger" (click)="remove.emit()">Retirer le logo</button> }
    </div>
    <div class="ref-grid">
      <label class="wide">Nom de l’application *<input required [(ngModel)]="client.name"></label>
      <label class="wide">Description<textarea rows="3" [(ngModel)]="client.description"></textarea></label>
      <label>Statut<select [ngModel]="client.status ?? null" (ngModelChange)="client.status = $event"><option [ngValue]="null">Non renseigné</option>
        @for (value of options().statuses; track value) { <option [ngValue]="value">{{ value | fr:'status' }}</option> }
      </select></label>
      <label>Dernière mise à jour<input type="date" [ngModel]="isoDate(client.lastUpdate)" (ngModelChange)="client.lastUpdate = $event"></label>
    </div>
    </section>
    <section [hidden]="page() !== 1">
    <h3>Rattachement et intégration</h3>
    <div class="ref-grid">
      @for (field of fields; track field) {
        <label>{{ lists[field] }}
          <select [ngModel]="client[field] ?? null" (ngModelChange)="client[field] = $event"><option [ngValue]="null">Non renseigné</option>
            @for (value of options()[field]; track value) { <option [ngValue]="value">{{ value | fr:field }}</option> }
          </select>
        </label>
      }
    </div>
    <h3>Contacts</h3>
    <div class="ref-grid">
      @if (client.contacts; as contacts) {
        <label>Contact métier<input [(ngModel)]="contacts.business"></label>
        <label>Contact technique<input [(ngModel)]="contacts.technical"></label>
        <label>Assistance<input [(ngModel)]="contacts.support"></label>
      }
    </div>
    </section>
  `,
})
export class ConsumerEditor {
  readonly page = input(0);
  readonly isoDate = isoDate;
  readonly profile = input.required<ApiConsumer>();
  readonly options = input.required<Repository['nomenclatures']>();
  readonly preview = input('');
  readonly upload = output<File>();
  readonly remove = output<void>();
  readonly lists = lists;
  readonly fields = ['category','ecosystem','partner','integrationType','ownership','department'] as const;
}
