import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const path = key => new URL('../public/data/' + key + '.json', import.meta.url);
const manifest = JSON.parse(readFileSync(path('manifest'), 'utf8'));
if (manifest.schemaVersion !== 1 || !Number.isSafeInteger(manifest.version) || manifest.version < 1) {
  throw new Error('Version du manifeste non valide.');
}

const files = {};
const data = {};
for (const key of ['apis', 'consumers', 'nomenclatures']) {
  const bytes = readFileSync(path(key));
  data[key] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  files[key] = createHash('sha256').update(bytes).digest('hex');
}
const { apis } = data.apis;
const statistics = {
  apis: apis.length,
  consumers: Object.keys(data.consumers).length,
  associations: apis.reduce((sum, api) => sum + api.consumers.length, 0),
};
const changes = Object.keys(files).filter(key => manifest.files?.[key] !== files[key]);
if (changes.length || Object.keys(statistics).some(key => manifest.statistics?.[key] !== statistics[key])) {
  if (!process.argv.includes('--write')) {
    console.error('Manifeste désynchronisé · ' + (changes.join(', ') || 'statistiques'));
    console.error('Vérifiez les modifications, puis exécutez npm run data:sync.');
    process.exit(1);
  }
  Object.assign(manifest, { version: manifest.version + 1, files, statistics });
  writeFileSync(path('manifest'), JSON.stringify(manifest, null, 2) + '\n');
}
console.log('Manifeste vérifié · version ' + manifest.version, statistics);
