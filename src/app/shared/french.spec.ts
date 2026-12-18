import { french } from './french';
import { searchable } from './search';

describe('Libellés français', () => {
  it('traduit selon le contexte et conserve les marques et les méthodes', () => {
    expect(french('ACTIVE', 'statuses')).toBe('Actif');
    expect(french('INACTIVE', 'status')).toBe('Inactif');
    expect(french('PROD', 'environment')).toBe('Production');
    expect(french('UAT', 'environments')).toBe('Recette utilisateur');
    expect(french('boolean', 'typeField')).toBe('Booléen');
    expect(french('PROD', 'partner')).toBe('PROD');
    expect(french('GET', 'method')).toBe('GET');
  });

  it('adapte les dates et les codes composés sans modifier les identifiants', () => {
    expect(french('2025-05-02', 'date')).toBe('02/05/2025');
    expect(french('02/05/2025', 'date')).toBe('02/05/2025');
    expect(french('EN_ATTENTE_DE_VALIDATION', 'status')).toBe('En attente de validation');
    expect(french('IN_DEVELOPMENT', 'status')).toBe('En développement');
    expect(searchable('BANQUE_DIGITALE')).toBe(searchable('Banque digitale'));
    expect(french(null)).toBe('');
  });
});
