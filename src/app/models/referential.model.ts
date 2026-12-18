import { ApiConsumer, BankingApi } from './api.model';

export type ApiRecord = Omit<BankingApi, 'id'>;
export const lists = {
  domains: 'Domaines des API', statuses: 'Statuts', environments: 'Environnements',
  category: 'Catégories des applications', ecosystem: 'Écosystèmes', partner: 'Partenaires',
  integrationType: 'Types d’intégration', ownership: 'Propriétaires', department: 'Directions',
};
export type ListKey = keyof typeof lists;
export const listKeys = Object.keys(lists) as ListKey[];
export const fileKeys = ['apis', 'consumers', 'nomenclatures'] as const;
export interface Repository {
  apis: ApiRecord[];
  consumers: Record<string, ApiConsumer>;
  nomenclatures: Record<ListKey, string[]>;
}
export interface Manifest {
  schemaVersion: number;
  version: number;
  files: Record<typeof fileKeys[number], string>;
}
export interface Publication {
  data: Repository;
  manifest: Manifest;
}
export interface Draft {
  data: Repository;
  base: Manifest;
  logos: Record<string, File>;
}
export const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
export function isoDate(value?: string | null) {
  return value?.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') ?? '';
}
export function revision(manifest: Manifest) {
  return [manifest.version, ...fileKeys.map(key => manifest.files[key])].join('-');
}
