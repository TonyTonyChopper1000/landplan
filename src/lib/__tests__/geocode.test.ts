import { afterEach, describe, expect, it, vi } from 'vitest';
import { geocode } from '../geocode';

afterEach(() => vi.unstubAllGlobals());

describe('geocode', () => {
  it('resolves coordinates and map links locally, without a request', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const r = await geocode('https://www.google.com/maps/@16.5062,80.648,15z');
    expect(r[0]).toMatchObject({ lat: 16.5062, lon: 80.648, kind: 'coordinates' });
    expect(f).not.toHaveBeenCalled();
  });
  it('searches addresses on Nominatim (India), maps the bounding box and caches repeats', async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => [{ display_name: 'Amaravati, Guntur, Andhra Pradesh, India', lat: '16.5735', lon: '80.3575', boundingbox: ['16.4', '16.7', '80.2', '80.5'], type: 'city' }] }));
    vi.stubGlobal('fetch', f);
    const r = await geocode('Amaravati');
    expect(r[0]).toMatchObject({ lat: 16.5735, lon: 80.3575, bbox: [80.2, 16.4, 80.5, 16.7] });
    const url = String((f.mock.calls[0] as unknown[])[0]);
    expect(url).toContain('nominatim.openstreetmap.org/search');
    expect(url).toContain('countrycodes=in');
    expect(url).toContain('q=Amaravati');
    await geocode('amaravati ');
    expect(f).toHaveBeenCalledTimes(1);
  });
});
