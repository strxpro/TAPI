import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VenuePin } from '../../api/contract';
import { similarTo } from './similar';

const pin = (id: string, name: string, lat: number, lng: number): VenuePin => ({ id, name, lat, lng, kind: 'cafe', open: true, offer: false, sponsored: false, visited: false });
const here = { id: 'new', name: 'Cafe Zorzyk', lat: 50.05, lng: 19.94 };

test('podobny lokal: to samo słowo w okolicy albo te same drzwi', () => {
  const found = similarTo(here, [
    pin('new', 'Cafe Zorzyk', 50.05, 19.94),
    pin('far', 'Zorzyk', 50.2, 19.94),
    pin('near', 'Zórzyk', 50.052, 19.94),
    pin('door', 'Szewc', 50.0501, 19.94),
    pin('kind', 'Cafe Regał', 50.051, 19.94),
  ]);
  assert.deepEqual(found.map(({ pin: { id } }) => id), ['door', 'near']);
});
