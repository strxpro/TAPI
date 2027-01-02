import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fogCell } from '../config/business';
import { cluster, roomAround, splitZoom, zoomStep } from './cluster';
import { copy } from './copy';
import { cellCentre, fogHoles, fogProgress } from './fog';
import { alongM, distanceM, formatDistance, lengthM, partOfLine, tilesOf, toLatLng, toWorld, worldPerMetre, worldPx } from './geo';
import { contrast, mix } from '../theme/colour';
import { VEIL } from './colors';
import { hourAt, HOURS } from './hours';
import { LOOK } from './ice';
import { DATA as bologna } from '../assets/mapy/it-bologna';
import { DATA as santaTeresa } from '../assets/mapy/it-santa-teresa-gallura';
import { DATA as cieszyn } from '../assets/mapy/pl-cieszyn';
import { DATA as krakow } from '../assets/mapy/pl-krakow';
import { DATA as pszczyna } from '../assets/mapy/pl-pszczyna';
import { DATA as skoczow } from '../assets/mapy/pl-skoczow';
import { cityOf } from './cities';
import { atZoom, coversMini, eachShape, FILLED, projectMini, unitsOf, type Group, type MiniData } from './mini';
import { townPortions } from './offline';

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

test('odkryte: procent liczony z pól kontraktu, w dół, bez powtórek i nigdy ponad 100', () => {
  assert.deepEqual(fogProgress({ cells: ['1_1', '1_2', '1_1'], total: 3 }), { done: 2, total: 3, ratio: 2 / 3, percent: 66 });
  assert.equal(fogProgress({ cells: ['1_1'], total: 400 }).percent, 0);
  assert.equal(fogProgress({ cells: [], total: 0 }).percent, 0);
  assert.equal(fogProgress({ cells: ['1_1', '1_2'], total: 1 }).percent, 100);
  assert.equal(fogProgress({ cells: Array.from({ length: 29 }, (_, i) => `1_${i}`), total: 100 }).percent, 29);
});

test('odkryte: środek pola leży w tym polu, a pole bez lokalu też jest odsłonięte', () => {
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

test('every name on the map can be read on every field it may lie on, also under the ice', () => {
  for (const [look, c] of Object.entries(HOURS)) {
    const fields = [c.land, c.park, c.meadow, c.sand, c.wall, ...c.roofs, ...c.blocks.houses, c.roadMain, c.roadStreet, c.roadPath, c.labelHalo];
    // The sheet itself, then its lightest plate and its darkest one.
    const iced = (field: string): string[] => {
      const sheet = mix(field, c.fog, VEIL[look === 'night' ? 'dark' : 'light']);
      return [sheet, mix(sheet, c.crack, LOOK.lighter), mix(sheet, c.iceSide, LOOK.darker)];
    };
    for (const field of fields) {
      for (const under of [field, ...iced(field)]) {
        // A name has a halo of 1.8 px around it, so it lies half on its halo and half on the field.
        assert.ok(contrast([c.labelDistrict, mix(under, c.labelHalo, 0.5)]) >= 4.5, `${look}: district on ${under}: ${contrast([c.labelDistrict, mix(under, c.labelHalo, 0.5)])}`);
        assert.ok(contrast([c.labelStreet, mix(under, c.labelHalo, 0.5)]) >= 4.5, `${look}: street on ${field}`);
      }
    }
    for (const field of [c.water, c.shine, c.bank]) for (const under of [field, ...iced(field)]) assert.ok(contrast([c.labelWater, mix(under, c.waterHalo, 0.4)]) >= 4.5, `${look}: river on ${field}`);
  }
});

const TOWNS = { 'pl-krakow': krakow, 'pl-skoczow': skoczow, 'pl-cieszyn': cieszyn, 'pl-pszczyna': pszczyna, 'it-bologna': bologna, 'it-santa-teresa-gallura': santaTeresa };
test('mapy w aplikacji: każda ma ulice, domy, wodę i zieleń wokół środka swojej miejscowości', () => {
  for (const [id, data] of Object.entries(TOWNS)) {
    const count: Partial<Record<Group, number>> = {};
    let far = 0;
    eachShape(data.shapes, (group, points) => {
      count[group] = (count[group] ?? 0) + 1;
      assert.ok(points.length >= (FILLED.has(group) ? 6 : 4), `${id} ${group}`);
      for (let i = 0; i < points.length; i += 2) if (points[i]! < -1 || points[i + 1]! < -1 || points[i]! > data.size[0] + 1 || points[i + 1]! > data.size[1] + 1) far++;
    });
    assert.equal(far, 0, `${id}: nothing outside of the drawing`);
    for (const group of ['green', 'garden', 'water', 'path', 'street', 'avenue', 'roof0', 'roof1', 'roof2'] as const) assert.ok((count[group] ?? 0) > 0, `${id} has no ${group}`);
    assert.ok((count.street ?? 0) > 100 && (count.roof0 ?? 0) > 200, `${id}: ${count.street} streets, ${count.roof0} roofs`);
    const { center, riverM, zoom } = cityOf({ id, lat: 0, lng: 0 });
    assert.equal(data.riverM, riverM, id);
    assert.ok(coversMini(data, { center, zoom: Math.max(zoom, 15), width: 390, height: 320 }), `${id}: the first look is covered`);
    assert.ok((data.names?.length ?? 0) > 30);
  }
  assert.ok(eachGroup(santaTeresa).has('sand'), 'a beach');
});
test('dookoła miejscowości: woda, zieleń i główne drogi, a pod mapą środka nie ma nic drugi raz', () => {
  for (const [id, { around, ...town }] of Object.entries(TOWNS)) {
    assert.ok(around, id);
    const { center } = cityOf({ id, lat: 0, lng: 0 });
    assert.ok(coversMini(around, { center, zoom: 12.6, width: 390, height: 844 }), `${id}: the whole phone, far away`);
    const seen = new Set<Group>();
    /** Around → units of the middle. */
    const k = around.grid / town.grid;
    const [dx, dy] = [0, 1].map((i) => (around.at[i]! - town.at[i]!) * unitsOf(town)) as [number, number];
    const edge = 90 / town.grid;
    eachShape(around.shapes, (group, points) => {
      seen.add(group);
      for (let i = 0; i < points.length; i += 2) {
        const [x, y] = [points[i]! * k + dx, points[i + 1]! * k + dy];
        assert.ok(x < edge || y < edge || x > town.size[0] - edge || y > town.size[1] - edge, `${id} ${group}: ${x} ${y}`);
      }
    });
    for (const group of ['green', 'water', 'street', 'avenue'] as const) assert.ok(seen.has(group), `${id} has no ${group} around`);
    assert.ok(!seen.has('roof0') && !seen.has('path'), id);
  }
});
const eachGroup = ({ shapes }: MiniData): Set<Group> => {
  const seen = new Set<Group>();
  eachShape(shapes, (group) => void seen.add(group));
  return seen;
};

test('bez sieci: ta sama miejscowość dla żywej mapy, w porcjach, dziury zostają w swoich kształtach', () => {
  for (const [id, data] of Object.entries(TOWNS)) {
    const portions = [...townPortions(data, cityOf({ id, lat: 0, lng: 0 }).center)].filter((some) => some.length);
    const all = portions.flat();
    assert.equal(new Set(all.map((f) => f.id)).size, all.length);
    const { center } = cityOf({ id, lat: 0, lng: 0 });
    let holes = 0;
    for (const { geometry } of all) {
      if (geometry.type !== 'MultiPolygon') continue;
      for (const [outside, ...inside] of geometry.coordinates) {
        const [x0, x1] = [Math.min(...outside!.map(([x]) => x)), Math.max(...outside!.map(([x]) => x))];
        assert.ok(Math.abs(x0 - center.lng) < 0.075 && Math.abs(outside![0]![1] - center.lat) < 0.065, `${id}: ${x0} ${outside![0]![1]}`);
        assert.deepEqual(outside![0], outside!.at(-1));
        for (const hole of inside) {
          holes++;
          assert.ok(hole.every(([x]) => x >= x0 - 1e-5 && x <= x1 + 1e-5), `${id}: a hole outside of its shape`);
        }
      }
    }
    assert.ok(holes > 0, id);
    assert.ok(portions.length > 1 && Math.max(...portions.map((some) => some.length)) < 200, id);
  }
});

test('mapa w aplikacji i żywa mapa: ten sam punkt w tym samym miejscu, także z arkuszem na dole', () => {
  const view = { center: KAZIMIERZ, zoom: 15, width: 390, height: 844, padding: { bottom: 400 } };
  assert.deepEqual(projectMini(view, KAZIMIERZ), { x: 195, y: 222 });
  const { x, y } = projectMini(view, RYNEK);
  const [a, b] = [toWorld(RYNEK), toWorld(KAZIMIERZ)];
  assert.ok(Math.abs(x - 195 - (a.x - b.x) * worldPx(15)) < 0.01 && Math.abs(y - 222 - (a.y - b.y) * worldPx(15)) < 0.01);
  const back = toLatLng(tilesOf(RYNEK));
  assert.ok(Math.abs(back.lat - RYNEK.lat) < 1e-9 && Math.abs(back.lng - RYNEK.lng) < 1e-9);
});

test('wartości ze stylu mapy liczone na zwykłym płótnie', () => {
  assert.equal(atZoom(['interpolate', ['linear'], ['zoom'], 10, 0, 20, 10], 15, 0), 5);
  assert.equal(atZoom(['interpolate', ['exponential', 2], ['zoom'], 10, 1, 11, 3], 9, 0), 1);
  assert.deepEqual(atZoom(['interpolate', ['linear'], ['zoom'], 10, ['literal', [0, 0]], 20, ['literal', [0, -10]]], 15, [0, 0]), [0, -5]);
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
