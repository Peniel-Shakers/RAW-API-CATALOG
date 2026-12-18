import { Pipe, PipeTransform } from '@angular/core';

const labels: Record<string, Record<string, string>> = {
  status: {
    ACTIVE: 'Actif', INACTIVE: 'Inactif', SUSPENDED: 'Suspendu', DEVELOPMENT: 'En développement',
    IN_DEVELOPMENT: 'En développement', DEPRECATED: 'Déprécié', IN_PROGRESS: 'En cours',
    DRAFT: 'Brouillon', PENDING: 'En attente', DISABLED: 'Désactivé', ARCHIVED: 'Archivé',
  },
  environment: {
    DEV: 'Développement', DEVELOPMENT: 'Développement', UAT: 'Recette utilisateur',
    PREPROD: 'Préproduction', PRE_PRODUCTION: 'Préproduction', PROD: 'Production',
    PRODUCTION: 'Production', TEST: 'Test', SANDBOX: 'Bac à sable',
  },
  category: { 'E-WALLET': 'Portefeuille électronique', 'MOBILE MONEY': 'Monnaie mobile' },
  integrationType: { VHOST: 'Hôte virtuel', VPN: 'Réseau privé virtuel (VPN)' },
  typeField: {
    STRING: 'Chaîne de caractères', NUMBER: 'Nombre', INTEGER: 'Entier', BOOLEAN: 'Booléen',
    ARRAY: 'Tableau', OBJECT: 'Objet', DATE: 'Date', DATETIME: 'Date et heure', FLOAT: 'Nombre décimal',
  },
  error: { INVALID_REQUEST: 'Requête invalide', ACCOUNT_NOT_FOUND: 'Compte introuvable' },
};

// Les libellés restent indépendants des clés de filtrage, des liens et des exports.
export function french(value: string | null | undefined, field = ''): string {
  if (!value) return '';
  if (field === 'description') {
    return value.replace('Service de transfert de compte RAWBANK vers Wallet ', 'Transfert du compte RAWBANK vers le portefeuille ')
      .replace(/^Service de transfert de Wallet (.+) vers compte RAWBANK\.$/, 'Transfert du portefeuille $1 vers le compte RAWBANK.')
      .replace('Système intégré d\'intégration des Wallets en ligne.', 'Intégration des portefeuilles électroniques en ligne.');
  }
  if (field === 'date') return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');
  if (field === 'method' || field === 'type') return value;
  const group = field === 'statuses' ? 'status' : field === 'environments' ? 'environment' : field;
  const key = value.trim().toLocaleUpperCase('fr-FR');
  const dictionary = Object.hasOwn(labels, group) ? labels[group] : undefined;
  if (dictionary && Object.hasOwn(dictionary, key)) return dictionary[key];
  if (field === 'consumer' || field === 'ecosystem') {
    if (key === 'CUSTOMER ONBOARDING') return 'Entrée en relation client';
    if (key === 'INTEGRATED REVENUE MANAGEMENT SYSTEM (IRMS)') return 'Système intégré de gestion des recettes (IRMS)';
    value = value.replace(/^Bank To Wallet /i, 'Compte vers portefeuille · ')
      .replace(/^Wallet To Bank /i, 'Portefeuille vers compte · ');
  }
  if (!value.includes('_')) return value;
  const words = value.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  if (words !== words.toUpperCase()) return words;
  return words.charAt(0) + words.slice(1).toLocaleLowerCase('fr-FR')
    .replace(/\b(api|soap|rest|http|xml|json|vpn|iso)\b/gi, word => word.toUpperCase());
}

@Pipe({ name: 'fr' })
export class FrenchPipe implements PipeTransform {
  transform(value: string | null | undefined, field = ''): string {
    return french(value, field);
  }
}
