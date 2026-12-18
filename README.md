# Catalogue des API Rawbank

Le portail permet de rechercher les API bancaires, de parcourir les applications consommatrices et d’ouvrir leurs fiches. Les favoris sont enregistrés dans le navigateur.

## Mettre à jour le catalogue

- Les fiches et leurs associations se trouvent dans [apis.json](src/app/data/apis.json).
- Les noms d’affichage, descriptions et logos des applications se configurent dans [consumers.json](src/app/data/consumers.json). Utilisez comme clé le nom de l’application tel qu’il apparaît dans le catalogue.
- Placez les images dans [public/img](public/img) et indiquez leur chemin relatif, par exemple `img/Illicocash-logo.png`. Une application sans logo s’affiche avec ses initiales.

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

Exécutez `npm run build`, puis servez le contenu de `dist/rawbank-api-platform/browser` depuis la racine du site. Une modification du catalogue nécessite une nouvelle compilation. Le portail sert à consulter le répertoire. Il n’exécute aucun appel aux API bancaires.

Exécutez `npm test -- --watch=false` pour vérifier le catalogue, la recherche et les favoris.
