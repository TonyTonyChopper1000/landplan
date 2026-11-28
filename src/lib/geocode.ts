// Address search with OpenStreetMap's Nominatim geocoder (free, no key).
// Usage policy: one request per search (no type-ahead), cache repeats, show attribution.
// https://operations.osmfoundation.org/policies/nominatim/
import { parseLocation } from './coords';

export type Place = { name: string; lat: number; lon: number; bbox?: [number, number, number, number]; kind?: string };

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const cache = new Map<string, Place[]>();

/**
 * Coordinates and map links resolve locally (nothing is sent); anything else is an address search
 * on Nominatim, biased to India.
 */
export async function geocode(query: string, signal?: AbortSignal): Promise<Place[]> {
  const q = query.trim();
  if (!q) return [];
  const ll = parseLocation(q);
  if (ll) return [{ name: `${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)}`, lat: ll.lat, lon: ll.lon, kind: 'coordinates' }];
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const url = `${ENDPOINT}?format=jsonv2&limit=6&addressdetails=0&countrycodes=in&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, { signal, headers: { 'Accept-Language': 'en' } });
  if (!r.ok) throw new Error(`Address search failed (${r.status})`);
  const rows = (await r.json()) as { display_name: string; lat: string; lon: string; boundingbox?: string[]; type?: string }[];
  const out: Place[] = rows.map((x) => ({
    name: x.display_name,
    lat: Number(x.lat),
    lon: Number(x.lon),
    kind: x.type,
    // Nominatim bbox order: [south, north, west, east].
    bbox: x.boundingbox ? [Number(x.boundingbox[2]), Number(x.boundingbox[0]), Number(x.boundingbox[3]), Number(x.boundingbox[1])] : undefined,
  }));
  cache.set(key, out);
  return out;
}

export const GEOCODE_ATTRIBUTION = 'Search © OpenStreetMap contributors (Nominatim)';
