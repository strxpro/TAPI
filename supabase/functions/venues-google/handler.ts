/**
 * Lets the app show Google's own card of a place (Places UI Kit): which place it is, and the key for drawing it.
 *
 * Ratings, opinions and photographs never pass through here. In the European Economic Area Google does not allow them to be read
 * with Places API for a guide to places, only its own card may show them, so Google draws it straight on the phone. The one
 * thing we look for ourselves is the number of the place: the only thing Google allows to be kept (docs/GOOGLE.md).
 *
 * Every opening is counted by the database before anything else happens (`edge_google_begin`), and the phone says only which
 * venue: a key or a place id sent by the phone is not even read.
 */
import { asGuest, asService, broken, failure, isRecord, personOf, tokenOf } from '../_shared/db.ts';
import { forApp } from '../_shared/http.ts';
import { secret } from '../_shared/secret.ts';

const SEARCH = 'https://places.googleapis.com/v1/places:searchText';
const WAIT_MS = 5_000;
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;
const M_PER_DEGREE = 111_320;

export interface GoogleCard {
  placeId: string;
  /** Works only on our own page (locked to its address in Google Cloud), so it may reach the phone. */
  key: string;
}
interface Ask {
  name: string;
  address: string;
  town: string | null;
  lat: number;
  lng: number;
  nearM: number;
}
const isAsk = (value: unknown): value is Ask =>
  isRecord(value) && typeof value.name === 'string' && typeof value.address === 'string' && typeof value.lat === 'number' &&
  typeof value.lng === 'number' && typeof value.nearM === 'number';

/** Asks for the place id and nothing else: such a question is free, and nothing else may be kept. `null` = not known to Google. */
async function find({ name, address, town, lat, lng, nearM }: Ask, key: string): Promise<string | null> {
  const [up, side] = [nearM / M_PER_DEGREE, nearM / (M_PER_DEGREE * Math.cos((lat * Math.PI) / 180))];
  const words = [name, address, town && !address.includes(town) ? town : ''].filter(Boolean).join(', ');
  let response: Response;
  try {
    response = await fetch(SEARCH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id' },
      body: JSON.stringify({
        textQuery: words,
        pageSize: 1,
        locationRestriction: {
          rectangle: { low: { latitude: lat - up, longitude: lng - side }, high: { latitude: lat + up, longitude: lng + side } },
        },
      }),
      signal: AbortSignal.timeout(WAIT_MS),
    });
  } catch (error) {
    throw broken('no answer from Google', error);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !isRecord(body)) throw broken(`Google answered ${response.status}`);
  const first: unknown = Array.isArray(body.places) ? body.places[0] : null;
  return isRecord(first) && typeof first.id === 'string' && PLACE_ID.test(first.id) ? first.id : null;
}

export default forApp(async ({ venueId }, request): Promise<GoogleCard | null> => {
  if (typeof venueId !== 'string' || !venueId || venueId.length > 80) throw failure('invalid', { fields: { venueId: 'format' } });
  const [key, finder] = [await secret('GOOGLE_CARD_KEY'), await secret('GOOGLE_PLACES_KEY')];
  if (!key || !finder) throw failure('not_allowed', { reason: 'off' });
  const token = tokenOf(request);
  const personId = token ? await personOf(token) : null;
  const known = await asGuest('edge_google_begin', { p: { venueId, ...(personId && { personId }) } }, request);
  if (!isRecord(known)) throw broken('edge_google_begin gave no answer');
  if (typeof known.placeId === 'string') return { placeId: known.placeId, key };
  if (!isAsk(known.ask)) return null;
  const placeId = await find(known.ask, finder);
  await asService('edge_google_found', { p: { venueId, placeId } });
  return placeId ? { placeId, key } : null;
});
