# Catalogue des API Rawbank

Le portail permet de rechercher les API bancaires, de parcourir les applications consommatrices et d’ouvrir leurs fiches. Les favoris sont enregistrés dans le navigateur.

## Préparer une modification

Le dossier [public/data](public/data) contient les API, les consommateurs, les nomenclatures et le manifeste initial. Le portail les charge à l’ouverture.

1. Dans **Référentiel**, sauvegardez la version publiée depuis **Import / Export**.
2. Créez, dupliquez ou modifiez les fiches. Enregistrez chaque formulaire pour conserver les changements dans le brouillon de ce navigateur. Si le stockage est indisponible, exportez le brouillon avant de quitter.
3. Vérifiez les associations et les écarts dans la vue d’ensemble. Corrigez les erreurs bloquantes et examinez les avertissements. Les 20 dernières opérations sont annulables pendant la session.
4. Téléchargez le ZIP complet. Un export de brouillon sert uniquement à reprendre le travail. Importer un JSON remplace sa collection entière dans le brouillon.

Les noms des API servent aux liens directs. Renommer une API peut invalider des favoris ou des liens partagés. Les logos sont servis depuis [public/img](public/img).

## Documenter une version

Dans `apis.json`, définissez `type` sur `REST` ou `SOAP` pour chaque API. Ajoutez les versions dans `versions` avec un identifiant unique et un tableau `endpoints` (vide si nécessaire). La liste affiche la méthode de la version REST la plus élevée.

### REST

Exemple d’entrée de `versions` pour une requête avec corps facultatif.

```json
{
  "version": "v1",
  "method": "POST",
  "endpoints": [{ "environment": "UAT", "url": "https://api.example/v1/items" }],
  "request": {
    "fields": [
      { "location": "query", "name": "lang", "type": "string", "required": false },
      { "location": "body", "name": "item.id", "type": "string", "required": true, "description": "Identifiant de l’article" }
    ],
    "query": { "lang": "fr" },
    "bodyRequired": false,
    "body": { "item": { "id": "A1" } }
  },
  "responses": [
    { "status": 200, "description": "Succès", "body": { "id": "A1" } },
    { "status": 400, "description": "Requête invalide", "body": { "code": "INVALID_REQUEST" } }
  ]
}
```

Utilisez `headers`, `path`, `query` ou `body` pour `location`. Les exemples JSON restent séparés des définitions de champs. Pour une requête sans corps, indiquez `"body": null` et omettez `bodyRequired`. Pour documenter un corps sans fournir d’exemple, renseignez uniquement `bodyRequired` et ses champs. Pour une réponse sans contenu, indiquez `"body": null`.

### SOAP

Chaque sens accepte `standard`, `xml` ou les deux. Exemple de version avec référence ISO en entrée et en sortie.

```json
{
  "version": "v1",
  "endpoints": [],
  "soap": {
    "input": { "standard": "ISO 20022 · pain.001" },
    "output": { "standard": "ISO 20022 · pain.002" }
  }
}
```

Ajoutez le message complet dans la chaîne `xml` de chaque sens concerné. Les guillemets et les sauts de ligne doivent être échappés conformément au format JSON. Omettez `output` si la sortie est inconnue.

## Publier le catalogue

En cas de modification manuelle dans `public/data`, exécutez `npm run data:sync` pour recalculer les empreintes et les compteurs, puis `npm test -- --watch=false` pour valider les données. La version augmente uniquement si le manifeste doit changer. La commande `npm run data:check` vérifie les empreintes sans modifier les fichiers. Elle s’exécute aussi avant les tests et la compilation. Les exports du portail incluent déjà leur manifeste.

Pour installer le portail, exécutez `npm ci` puis `npm run build` et servez le contenu de `dist/rawbank-api-platform/browser` à la racine du site. Conservez les données publiées et les images ajoutées lors des futures mises à jour du logiciel.

Pour publier sans recompilation, décompressez le ZIP hors du site. Copiez les nouveaux logos dans `img/`, puis `data/apis.json`, `data/consumers.json` et `data/nomenclatures.json`. Remplacez **data/manifest.json en dernier**. Préférez une bascule atomique du dossier complet si possible. Conservez les octets des fichiers, y compris les fins de ligne. Désactivez la mise en cache HTTP de `data/`.

Le portail contrôle le manifeste toutes les 60 secondes et vérifie les empreintes avant de remplacer le catalogue en mémoire. En cas de transfert incomplet, une session ouverte conserve ses données. Une nouvelle session peut devoir réessayer. Pour revenir en arrière, restaurez le ZIP de sauvegarde dans le même ordre.

Le portail ne modifie aucun fichier distant. Limitez les droits de publication sur le serveur et coordonnez les transferts. Vérifiez la version juste avant le transfert, car deux exports concurrents restent possibles. Si la publication a changé, exportez votre brouillon et reportez les changements sur la nouvelle version. N’importez une ancienne sauvegarde complète que pour remplacer les collections actuelles. Tout lecteur autorisé à consulter le site peut lire les JSON. N’y placez aucun secret.

Exécutez `npm test -- --watch=false` pour les contrôles automatisés.
