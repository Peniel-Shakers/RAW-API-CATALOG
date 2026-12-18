export function searchable(value: string): string {
  return value.replace(/_+/g, ' ').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export const collator = new Intl.Collator('fr-FR', { sensitivity: 'base', numeric: true });
