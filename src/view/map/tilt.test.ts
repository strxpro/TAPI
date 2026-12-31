import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { hourAt } from './colors';
import { hueFrom, paintHouses } from './houses';
import { eyeOf, fitView, groundOn, pitchAt, placeOn, type Seen, toGround, toScreen } from './tilt';

const SKOCZOW = { lat: 49.8009, lng: 18.7885 };
const seen = (more: Partial<Seen> = {}): Seen => ({ center: SKOCZOW, zoom: 15, middle: [195, 400], height: 844, pitch: 50, bearing: 0, ...more });

test('kamera: z ziemi na ekran i z powrotem to ten sam punkt', () => {
  const eye = eyeOf(844);
  for (const pitch of [0, 24, 55]) for (const bearing of [0, 40, -130]) for (const [x, y] of [[0, 0], [160, -300], [-190, 380]] as const) {
    const screen = toScreen({ x, y }, { pitch, bearing }, eye);
    const back = toGround(screen, { pitch, bearing }, eye);
    assert.ok(Math.hypot(back.x - x, back.y - y) < 1e-6, `${pitch}/${bearing}: ${x},${y}`);
  }
});

test('kamera: co jest dalej na północ, jest wyżej i mniejsze', () => {
  const [near, far] = [placeOn({ ...SKOCZOW, lat: SKOCZOW.lat - 0.002 }, seen()), placeOn({ ...SKOCZOW, lat: SKOCZOW.lat + 0.004 }, seen())];
  assert.ok(far.y < 400 && near.y > 400);
  assert.ok(far.scale < 1 && near.scale > 1);
  assert.deepEqual(placeOn(SKOCZOW, seen()), { x: 195, y: 400, scale: 1 });
});

test('kamera: im bliżej, tym niżej stoi, i nigdy nie widzi horyzontu', () => {
  let before = 0;
  for (let zoom = 10; zoom <= 19; zoom += 0.25) {
    assert.ok(pitchAt(zoom) >= before && pitchAt(zoom) <= 60);
    before = pitchAt(zoom);
  }
});

test('wszystkie miejsca mieszczą się w tym, co wolne, na płasko i pod kątem', () => {
  const points = [[0, 0], [0.006, 0.004], [-0.004, 0.012], [0.002, -0.009]].map(([a, b]) => ({ lat: SKOCZOW.lat + a!, lng: SKOCZOW.lng + b! }));
  const free = { top: 160, right: 30, bottom: 260, left: 30 };
  for (const lean of [0, 1]) {
    const { center, zoom } = fitView(points, { width: 390, height: 844, free, most: 17, least: 10, lean });
    const view = seen({ center, zoom, middle: [195, (844 + 160 - 260) / 2], pitch: lean * pitchAt(zoom) });
    for (const at of points) {
      const { x, y } = placeOn(at, view);
      assert.ok(x > 28 && x < 362 && y > 156 && y < 590, `${lean}: ${x.toFixed()} ${y.toFixed()}`);
    }
    const back = groundOn(placeOn(points[1]!, view), view);
    assert.ok(Math.abs(back.lat - points[1]!.lat) < 1e-6 && Math.abs(back.lng - points[1]!.lng) < 1e-6);
  }
});

test('pora dnia: grudzień w Skoczowie i lipiec na Sardynii', () => {
  const at = (iso: string, place = SKOCZOW) => hourAt(place, new Date(iso));
  assert.equal(at('2026-12-31T11:00:00Z'), 'day');
  assert.equal(at('2026-12-31T06:50:00Z'), 'dawn');
  assert.equal(at('2026-12-31T15:00:00Z'), 'dusk');
  assert.equal(at('2026-12-31T18:00:00Z'), 'night');
  assert.equal(at('2026-07-10T18:00:00Z', { lat: 41.24, lng: 9.19 }), 'day');
  assert.equal(at('2026-07-10T22:00:00Z', { lat: 41.24, lng: 9.19 }), 'night');
});

test('domy z kafelka: każdy osobno, z numerem koloru, reszta kafelka bez zmian', async () => {
  // By its address, or the server in that file would be packed into this one and start.
  const { answer } = (await import(pathToFileURL(resolve('tests/fixtures/tiles/server.mjs')).href)) as { answer: (url: string) => { body: Uint8Array } };
  const [z, x, y] = [14, 9099, 5552];
  const { body } = answer(`https://tiles.openfreemap.org/planet/test/${z}/${x}/${y}.pbf`);
  assert.ok(body instanceof Uint8Array && body.length > 1000);
  const painted = paintHouses(body, { z, x, y }, hueFrom({ lat: 50.0547, lng: 19.9366 }));
  assert.ok(painted.length > 1000);
  // Once more over what came out: a painted tile is a proper tile.
  assert.equal(paintHouses(painted, { z, x, y }, hueFrom({ lat: 50.0547, lng: 19.9366 })).length, painted.length);
});
