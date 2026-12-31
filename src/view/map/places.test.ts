import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LatLng } from '../api/contract';
import { VENUES } from '../api/demo/seed/venues';
import { LISTED } from '../assets/lokale/spis';
import { DATA as krakow } from '../assets/mapy/pl-krakow';
import { tilesOf, worldPerMetre } from './geo';
import type { MiniData } from './mini';
import { miniOf } from './minis';

/** Half a phone of streets at the first zoom: with less, a place at the edge stands on an empty field. */
const AROUND_M = 300;

/** Metres of map to the nearest edge; below zero when the place is outside. */
function room({ at, size, grid }: MiniData, place: LatLng): number {
  const { x, y } = tilesOf(place);
  const [width, height] = [size[0] * (grid / 4096), size[1] * (grid / 4096)];
  const tile = Math.min(x - at[0], at[0] + width - x, y - at[1], at[1] + height - y);
  return tile / (worldPerMetre(place.lat) * 2 ** 14);
}

test('mapa w aplikacji: każdy przykładowy lokal ma dookoła ulice, a nie puste pole', () => {
  for (const { key, lat, lng } of VENUES) {
    const metres = room(krakow, { lat, lng });
    assert.ok(metres >= AROUND_M, `${key}: ${Math.round(metres)} m to the edge`);
  }
});

test('każdy prawdziwy lokal z listy też, w każdym mieście', async () => {
  // `miniOf` opens shapes for a canvas; here only the numbers matter.
  globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} } as unknown as typeof Path2D;
  for (const [town, { read }] of Object.entries(LISTED)) {
    const known = await miniOf(town);
    assert.ok(known, `${town} has no map of its own`);
    for (const { name, lat, lng } of (await read()).default.places) {
      const metres = room(known.data, { lat, lng });
      assert.ok(metres >= AROUND_M, `${town} ${name}: ${Math.round(metres)} m to the edge`);
    }
  }
});
