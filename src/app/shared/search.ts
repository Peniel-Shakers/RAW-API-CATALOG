export function searchable(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
