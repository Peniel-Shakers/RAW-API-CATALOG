import { isoDate } from '../../models/referential.model';
import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiConsumer } from '../../models/api.model';
import { lists, Repository } from '../../models/referential.model';

@Component({
  selector: 'app-consumer-editor',
  imports: [FormsModule],
  template: `
    @let client = profile();
    <div class="ref-grid">
      <label>Nom de l’application<input required [(ngModel)]="client.name"></label>
      <label>Description<textarea [(ngModel)]="client.description"></textarea></label>
      @for (field of fields; track field) {
        <label>{{ lists[field] }}
          <select [(ngModel)]="client[field]"><option [ngValue]="null">Non renseigné</option>
            @for (value of options()[field]; track value) { <option>{{ value }}</option> }
          </select>
        </label>
      }
      <label>Statut<select [(ngModel)]="client.status"><option [ngValue]="null">Non renseigné</option>
        @for (value of options().statuses; track value) { <option>{{ value }}</option> }
      </select></label>
      <label>Dernière mise à jour<input type="date" [ngModel]="isoDate(client.lastUpdate)" (ngModelChange)="client.lastUpdate = $event"></label>
      @if (client.contacts; as contacts) {
        <label>Contact métier<input [(ngModel)]="contacts.business"></label>
        <label>Contact technique<input [(ngModel)]="contacts.technical"></label>
        <label>Support<input [(ngModel)]="contacts.support"></label>
      }
    </div>
    <div class="ref-line">
      @if (client.image) {
        <img class="ref-logo" [src]="preview() || client.image" alt="Logo">
        <button type="button" (click)="remove.emit()">Retirer le logo</button>
      }
      <label>Logo PNG, JPEG ou WebP · 2 Mo maximum
        <input #file type="file" accept="image/png,image/jpeg,image/webp"
          (change)="file.files?.length && upload.emit(file.files![0]); file.value = ''">
      </label>
    </div>
  `,
})
export class ConsumerEditor {
  readonly isoDate = isoDate;
  readonly profile = input.required<ApiConsumer>();
  readonly options = input.required<Repository['nomenclatures']>();
  readonly preview = input('');
  readonly upload = output<File>();
  readonly remove = output<void>();
  readonly lists = lists;
  readonly fields = ['category','ecosystem','partner','integrationType','ownership','department'] as const;
}
