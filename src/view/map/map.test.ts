import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fogCell } from '../config/business';
import { cluster, roomAround, splitZoom, zoomStep } from './cluster';
import { copy } from './copy';
import { cellCentre, fogHoles, fogProgress } from './fog';
import { alongM, distanceM, formatDistance, lengthM, partOfLine, toWorld, worldPerMetre, worldPx } from './geo';
import { contrast, mix } from '../theme/colour';
import { GUEST_DARK, GUEST_LIGHT, VEIL } from './colors';
import { buildTown } from './town';

const RYNEK = { lat: 50.0619, lng: 19.9369 };
const KAZIMIERZ = { lat: 50.0515, lng: 19.9455 };

let seed = 3;
const random = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);
const many = Array.from({ length: 600 }, (_, i) => ({
  id: `v${i}`, lat: 50.05 + random() * 0.03, lng: 19.92 + random() * 0.05, offer: random() > 0.8, state: random() > 0.5 ? ('open' as const) : ('closed' as const),
}));

test('odległość zgadza się z rachunkiem na kartce', () => {
  assert.ok(Math.abs(distanceM(RYNEK, KAZIMIERZ) - 1309) < 5);
  assert.equal(distanceM(RYNEK, RYNEK), 0);
});

test('skala mapy: metr w pikselach zgadza się z odległością', () => {
  const a = toWorld(RYNEK);
  const b = toWorld(KAZIMIERZ);
  const metres = Math.hypot(a.x - b.x, a.y - b.y) / worldPerMetre(50.0567);
  // The map uses the equator's radius, so it differs from the real distance by up to 0.3%.
  assert.ok(Math.abs(metres / distanceM(RYNEK, KAZIMIERZ) - 1) < 0.005);
});

test('linia: połowa drogi i rysowanie po kawałku', () => {
  const line = [RYNEK, { lat: 50.0515, lng: 19.9369 }, KAZIMIERZ];
  const half = partOfLine(line, 0.5);
  assert.ok(Math.abs(lengthM(half) - lengthM(line) / 2) < 1);
  assert.deepEqual(partOfLine(line, 1), line);
  assert.deepEqual(alongM(line, 1e9).at, KAZIMIERZ);
});

test('odległość po ludzku', () => {
  assert.equal(formatDistance(3, 'pl'), '10 m');
  assert.equal(formatDistance(423, 'pl'), '420 m');
  assert.equal(formatDistance(1240, 'pl'), '1,2 km');
  assert.equal(formatDistance(996, 'en'), '1 km');
});

test('grupy: nic na siebie nie nachodzi i nikt nie ginie, także między progami przybliżenia', () => {
  for (const zoom of [11, 12.5, 14, 15.5, 17]) {
    const groups = cluster(many, zoom, 52);
    assert.equal(groups.flatMap((g) => g.pins).length, many.length);
    for (const at of [zoom, zoom + 0.49]) {
      assert.equal(zoomStep(at), zoom);
      const points = groups.map(({ lead }) => toWorld(lead)).map(({ x, y }) => ({ x: x * worldPx(at), y: y * worldPx(at) }));
      points.forEach((a, i) => points.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 52)));
    }
  }
});

test('grupy: wybrany lokal zawsze stoi sam, kolejność danych nic nie zmienia', () => {
  const groups = cluster(many, 12, 52, 'v7');
  assert.deepEqual(groups.at(-1)?.pins.map((p) => p.id), ['v7']);
  const ids = (list: typeof groups) => list.map((g) => g.lead.id).sort();
  assert.deepEqual(ids(cluster([...many].reverse(), 12, 52, 'v7')), ids(groups));
});

test('grupy: lokale pod jednym adresem nigdy się nie rozejdą', () => {
  assert.equal(splitZoom([{ id: 'a', ...RYNEK }, { id: 'b', ...RYNEK }], 13, 52, 19), null);
  const split = splitZoom([{ id: 'a', ...RYNEK }, { id: 'b', ...KAZIMIERZ }], 8, 52, 19);
  assert.ok(split !== null && split > 8 && split < 13);
});

test('mgła: procent liczony z pól kontraktu, w dół, bez powtórek i nigdy ponad 100', () => {
  assert.deepEqual(fogProgress({ cells: ['1_1', '1_2', '1_1'], total: 3 }), { done: 2, total: 3, ratio: 2 / 3, percent: 66 });
  assert.equal(fogProgress({ cells: ['1_1'], total: 400 }).percent, 0);
  assert.equal(fogProgress({ cells: [], total: 0 }).percent, 0);
  assert.equal(fogProgress({ cells: ['1_1', '1_2'], total: 1 }).percent, 100);
  assert.equal(fogProgress({ cells: Array.from({ length: 29 }, (_, i) => `1_${i}`), total: 100 }).percent, 29);
});

test('mgła: środek pola leży w tym polu, a pole bez lokalu też jest odsłonięte', () => {
  const cell = fogCell(RYNEK.lat, RYNEK.lng);
  const centre = cellCentre(cell);
  assert.ok(centre);
  assert.equal(fogCell(centre.lat, centre.lng), cell);
  assert.equal(cellCentre('nic'), null);
  const place = { venueId: 'v', visits: 1, lastAt: '2026-01-01T12:00:00Z', ...RYNEK };
  assert.equal(fogHoles({ cells: [cell], places: [place] }).length, 1);
  assert.equal(fogHoles({ cells: [cell, fogCell(KAZIMIERZ.lat, KAZIMIERZ.lng), 'nic'], places: [place] }).length, 2);
  assert.deepEqual(fogHoles(null), []);
});

test('teksty: te same klucze w trzech językach, polska liczba mnoga', () => {
  const keys = Object.keys(copy.pl);
  for (const words of Object.values(copy)) assert.deepEqual(Object.keys(words), keys);
  assert.equal(copy.pl.group(3), '3 lokale w tym miejscu');
  assert.equal(copy.pl.group(12), '12 lokali w tym miejscu');
  assert.equal(copy.pl.group(23), '23 lokale w tym miejscu');
});

test('every name on the map can be read on every field it may lie on, also under the mist', () => {
  for (const [look, c] of [['light', GUEST_LIGHT], ['dark', GUEST_DARK]] as const) {
    const fields = [c.land, c.park, c.meadow, c.wall, ...c.roofs, c.roadMain, c.roadStreet, c.roadPath, c.labelHalo];
    for (const field of fields) {
      for (const under of [field, mix(field, c.fog, VEIL[look])]) {
        // A name has a halo of 1.8 px around it, so it lies half on its halo and half on the field.
        assert.ok(contrast([c.labelDistrict, mix(under, c.labelHalo, 0.5)]) >= 4.5, `${look}: district on ${under}: ${contrast([c.labelDistrict, mix(under, c.labelHalo, 0.5)])}`);
        assert.ok(contrast([c.labelStreet, mix(under, c.labelHalo, 0.5)]) >= 4.5, `${look}: street on ${field}`);
      }
    }
    for (const field of [c.water, c.shine, c.bank]) for (const under of [field, mix(field, c.fog, VEIL[look])]) assert.ok(contrast([c.labelWater, mix(under, c.shine, 0.4)]) >= 4.5, `${look}: river on ${field}`);
  }
});

test('the town drawn from memory: the same every time, thousands of houses inside the middle of the city', () => {
  const make = () => {
    const work = buildTown();
    for (;;) {
      const step = work.next();
      if (step.done) return step.value;
    }
  };
  const one = make();
  assert.deepEqual(make().features.length, one.features.length);
  const walls = one.features.filter((f) => f.properties.kind === 'wall').flatMap((f) => (f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []));
  assert.ok(walls.length > 2500 && walls.length < 12000, `${walls.length} houses`);
  for (const [ring] of walls) for (const [lng, lat] of ring!) assert.ok(Math.abs(lat - 50.053) < 0.03 && Math.abs(lng - 19.945) < 0.05);
  const names = one.features.map((f) => f.properties.name).filter(Boolean);
  assert.ok(names.includes('Floriańska') && names.includes('Szeroka'));
});

test('miejsce wokół pinezki: do najbliższej, bez wybranej, i rośnie z przybliżeniem', () => {
  const pin = (id: string, lng: number) => ({ id, lat: RYNEK.lat, lng });
  const pins = [pin('a', 19.9369), pin('b', 19.9379), pin('c', 19.9409)];
  const groups = (zoom: number, selected: string | null = null) => cluster(pins, zoom, 1, selected);
  const near = roomAround(groups(16), 16);
  assert.equal(near.get('a'), near.get('b'), 'a pair has the same room');
  assert.ok(near.get('c')! > near.get('b')!);
  assert.ok(Math.abs(roomAround(groups(17), 17).get('a')! - near.get('a')! * 2) < 1);
  assert.ok(roomAround(groups(16, 'b'), 16, 'b').get('a')! > near.get('a')!, 'the chosen one stands above, the rest need not shrink');
  assert.equal(roomAround(cluster([pins[0]!], 16, 1), 16).get('a'), 400);
});
