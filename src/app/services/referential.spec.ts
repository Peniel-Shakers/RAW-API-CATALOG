import { vi } from 'vitest';
import { ApiCatalogService } from './api-catalog.service';
import { pack } from './transfer';
import { validate } from './validation';
import { isoDate, Repository } from '../models/referential.model';
import apis from '../../../public/data/apis.json';
import consumers from '../../../public/data/consumers.json';
import nomenclatures from '../../../public/data/nomenclatures.json';

const fixture = () => structuredClone({ ...apis, consumers, nomenclatures }) as Repository;

describe('Référentiel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('valide la publication et refuse les associations orphelines et les doublons', () => {
    const data = fixture();
    expect(validate(data).errors).toEqual([]);
    data.apis[0].consumers.push({ name: 'inexistant' });
    data.apis.push(data.apis[0]);
    expect(validate(data).errors.join(' ')).toMatch(/doublon/);
    expect(validate(data).errors.join(' ')).toMatch(/Association inconnue/);
  });

  it('conserve les dates françaises et ISO dans le même ordre chronologique', () => {
    expect(isoDate('02/05/2025')).toBe('2025-05-02');
    expect(isoDate('2025-05-02')).toBe('2025-05-02');
  });

  it('conserve le catalogue précédent pendant une publication incomplète', async () => {
    const data = fixture();
    const files = pack(data, 1);
    const server = vi.fn(async (url: string) => new Response(new Uint8Array(files[url.split('?')[0]])));
    vi.stubGlobal('fetch', server);
    const service = new ApiCatalogService();
    expect(await service.refresh()).toBe(true);
    const before = service.published();
    await service.refresh();
    expect(server).toHaveBeenCalledTimes(5);
    data.apis[0].description = 'Nouvelle publication';
    const next = pack(data, 2);
    files['data/manifest.json'] = next['data/manifest.json'];
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await service.refresh()).toBe(false);
      expect(service.error()).toContain('apis.json');
      expect(service.published()).toBe(before);
    } finally { log.mockRestore(); }
    Object.assign(files, next);
    expect(await service.refresh()).toBe(true);
    expect(service.published()?.data.apis[0].description).toBe('Nouvelle publication');
  });
});
