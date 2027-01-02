import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DATA as bologna } from '../assets/mapy/it-bologna';
import { DATA as santaTeresa } from '../assets/mapy/it-santa-teresa-gallura';
import { DATA as cieszyn } from '../assets/mapy/pl-cieszyn';
import { DATA as krakow } from '../assets/mapy/pl-krakow';
import { DATA as pszczyna } from '../assets/mapy/pl-pszczyna';
import { DATA as skoczow } from '../assets/mapy/pl-skoczow';
import { distanceM } from './geo';
import type { MiniData } from './mini';
import { bearing, bendsOf, findWay, follow, headingAt, minutesOf, nextTurn, openStreets, openStreetsSoftly, spotAt, wholeM, type Spot, type Streets } from './streets';

/* A town of a few streets, written the way tools/mapy writes it. One unit is about 2.5 m here. */
const LETTERS = ' !#$%&()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~';
const number = (value: number): string => {
  let n = value < 0 ? -2 * value - 1 : 2 * value;
  if (n < 75) return LETTERS[n]!;
  n -= 75;
  const room = (LETTERS.length - 2 - 75) * LETTERS.length;
  if (n < room) return LETTERS[75 + Math.floor(n / LETTERS.length)]! + LETTERS[n % LETTERS.length]!;
  return LETTERS[LETTERS.length - 2]! + LETTERS[Math.floor(n / LETTERS.length)]! + LETTERS[n % LETTERS.length]!;
};
type Line = readonly (readonly [number, number])[];
function town(lines: { path?: Line[]; street?: Line[]; avenue?: Line[]; motorway?: Line[] }, names: MiniData['names'] = []): Streets {
  let out = '';
  let [x, y] = [0, 0];
  for (const group of ['green', 'garden', 'sand', 'stream', 'water', 'river', 'square', 'path', 'street', 'avenue', 'motorway', 'rail', 'roof0', 'roof1', 'roof2']) {
    const some = lines[group as keyof typeof lines] ?? [];
    out += number(some.length);
    for (const line of some) {
      out += number(line.length);
      for (const [px, py] of line) {
        out += number(px - x) + number(py - y);
        [x, y] = [px, py];
      }
    }
  }
  return openStreets({ at: [9000, 5600], size: [400, 400], grid: 6, shapes: out, names });
}
const go = (streets: Streets, a: readonly [number, number], b: readonly [number, number], gait: 'walk' | 'bike' = 'walk') => {
  const at = ([x, y]: readonly [number, number]) => streets.back({ x: x * streets.unit, y: y * streets.unit });
  return findWay(streets, at(a), at(b), gait);
};
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} nie jest blisko ${b}`);

test('dwie ulice, które się krzyżują w środku, mają skrzyżowanie', () => {
  const streets = town({ street: [[[20, 200], [380, 200]]], avenue: [[[200, 20], [200, 380]]] });
  const way = go(streets, [30, 200], [200, 370])!;
  near(way.metres, 340 * streets.unit, 2);
  assert.deepEqual(way.turns.map(({ side }) => side), ['right']);
  near(way.turns[0]!.m, 170 * streets.unit, 2);
  assert.deepEqual(go(streets, [30, 200], [200, 30])!.turns.map(({ side }) => side), ['left']);
  assert.deepEqual(go(streets, [30, 200], [370, 200])!.turns, [], 'prosto przez skrzyżowanie nic się nie mówi');
});

test('ulica, która kończy się krok przed drugą, jest z nią połączona', () => {
  const streets = town({ street: [[[20, 100], [380, 100]], [[200, 102], [200, 300]]] });
  const way = go(streets, [30, 100], [200, 290])!;
  assert.ok(way);
  assert.deepEqual(way.turns.map(({ side }) => side), ['right']);
});

test('gdzie nie ma przejścia, nie ma drogi, a po autostradzie nikt nie idzie', () => {
  const apart = town({ street: [[[20, 40], [380, 40]], [[20, 360], [380, 360]]] });
  // The other street stands alone: it is not a place one can get to, so the nearest one that is counts.
  assert.equal(go(apart, [200, 40], [200, 360]), null);
  const motorway = town({ street: [[[20, 40], [380, 40]]], motorway: [[[200, 40], [200, 360]]] });
  assert.equal(go(motorway, [30, 40], [200, 350]), null);
});

test('daleko od każdej ulicy nie ma uczciwej drogi, a z podwórka jest', () => {
  const streets = town({ street: [[[20, 40], [380, 40]]] });
  assert.equal(go(streets, [30, 40], [200, 300]), null);
  const way = go(streets, [30, 40], [200, 60])!;
  near(way.metres, 170 * streets.unit, 2);
  near(wholeM(way), 190 * streets.unit, 3);
  assert.equal(findWay(streets, { lat: 0, lng: 0 }, { lat: 0, lng: 0.1 }, 'walk'), null);
});

test('jedna ulica: droga bez skrętów, w obie strony tak samo długa', () => {
  const streets = town({ street: [[[20, 40], [200, 40], [380, 90]]] });
  const [there, back] = [go(streets, [30, 40], [370, 87])!, go(streets, [370, 87], [30, 40])!];
  near(there.metres, back.metres, 0.5);
  assert.deepEqual([there.turns, back.turns], [[], []], 'łuk ulicy to nie skręt');
});

test('nazwa ulicy stoi przy skręcie, który na nią prowadzi', () => {
  const streets = town({ street: [[[20, 200], [200, 200]], [[200, 200], [200, 380]], [[200, 200], [380, 200]]] }, [[110, 200, 0, 180, 'Rynek'], [200, 290, 90, 180, 'Bielska']]);
  const way = go(streets, [30, 200], [200, 370])!;
  assert.equal(way.street, 'Rynek');
  assert.deepEqual(way.turns.map(({ side, street }) => [side, street]), [['right', 'Bielska']]);
  assert.equal(nextTurn(way, 0)?.street, 'Bielska');
  assert.equal(nextTurn(way, way.turns[0]!.m + 5), null);
});

test('idąc po drodze, wiadomo gdzie się jest i ile w bok', () => {
  const streets = town({ street: [[[20, 200], [200, 200]], [[200, 200], [200, 380]], [[200, 200], [380, 200]]] });
  const way = go(streets, [30, 200], [200, 370])!;
  const u = streets.unit;
  const on = follow(way, { x: 100 * u, y: 206 * u });
  near(on.m, 70 * u, 1);
  near(on.aside, 6 * u, 0.5);
  near(headingAt(way, 20), 90, 1);
  near(headingAt(way, way.metres - 5), 180, 1);
  const end = spotAt(way, way.metres + 100);
  near(end.x, 200 * u, 0.5);
  near(bearing({ x: 0, y: 0 }, { x: 0, y: -5 }), 0, 0.01);
  near(bearing({ x: 0, y: 0 }, { x: -5, y: 0 }), 270, 0.01);
});

test('minuty: spokojny krok i spokojny rower', () => {
  assert.deepEqual([minutesOf(10, 'walk'), minutesOf(780, 'walk'), minutesOf(2200, 'bike')], [1, 10, 10]);
});

let seed = 11;
const random = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);

test('Kraków: z Rynku na Józefa idzie się Grodzką', () => {
  const streets = openStreets(krakow);
  const way = findWay(streets, { lat: 50.0614, lng: 19.9372 }, { lat: 50.0515, lng: 19.9455 }, 'walk')!;
  assert.ok(way.metres > 1400 && way.metres < 1900, `${way.metres} m`);
  const names = way.turns.flatMap(({ street }) => street ?? []);
  assert.deepEqual(names.filter((name, i) => name !== names[i - 1]), ['Grodzka', 'Józefa']);
  assert.ok(findWay(streets, { lat: 52.2297, lng: 21.0122 }, { lat: 50.0515, lng: 19.9455 }, 'walk') === null, 'z Warszawy nie ma drogi po tej mapie');
});

test('każdy zakręt drogi jest powiedziany, także do Siorba przez Dietla i Miodową', () => {
  const streets = openStreets(krakow);
  const ends: [number, number][] = [[50.05369, 19.94796], [50.0515, 19.9455], [50.0497, 19.9448], [50.0665, 19.945], [50.0571, 19.9262]];
  for (const from of [[50.0619, 19.9369], [50.0553, 19.9379]] as const) {
    for (const to of ends) {
      const way = findWay(streets, { lat: from[0], lng: from[1] }, { lat: to[0], lng: to[1] }, 'walk')!;
      for (const { m, turn } of bendsOf(way)) {
        if (m <= 4 || way.metres - m <= 8) continue;
        const said = way.turns.some((one) => Math.abs(one.m - m) < 18 && (one.side === 'back' || one.side.includes('left') === turn < 0));
        assert.ok(said, `${to}: ${Math.round(turn)}° po ${Math.round(m)} m z ${Math.round(way.metres)} bez słowa`);
      }
      if (to === ends[0] && from[0] > 50.06) assert.deepEqual(way.turns.slice(-2).map(({ side, street }) => [side, street]), [['right', undefined], ['right', 'Miodowa']]);
    }
  }
});

test('każde miasto z własną mapą: prawie wszędzie da się dojść, nie krócej niż w linii prostej i bez wielkich kółek', () => {
  for (const [name, data] of Object.entries({ krakow, skoczow, cieszyn, pszczyna, bologna, santaTeresa })) {
    const streets = openStreets(data);
    const main = streets.graph.long.reduce((sum, long, i) => sum + (streets.graph.main[streets.graph.a[i]!] ? long : 0), 0);
    assert.ok(main / streets.graph.long.reduce((sum, long) => sum + long, 0) > 0.85, `${name}: ulice są w kawałkach`);
    const place = (): Spot => ({ x: streets.size.x * (0.2 + 0.6 * random()), y: streets.size.y * (0.2 + 0.6 * random()) });
    let found = 0;
    const longer: number[] = [];
    for (let i = 0; i < 60; i++) {
      const [a, b] = [streets.back(place()), streets.back(place())];
      const way = findWay(streets, a, b, i % 2 ? 'walk' : 'bike');
      if (!way) continue;
      found++;
      const straight = distanceM(a, b);
      assert.ok(wholeM(way) > straight * 0.985, `${name}: droga krótsza niż linia prosta`);
      assert.ok(way.turns.every((turn, k) => turn.m > (way.turns[k - 1]?.m ?? 0) && turn.m < way.metres), `${name}: skręty po kolei`);
      if (straight > 400) longer.push(wholeM(way) / straight);
    }
    assert.ok(found >= 55, `${name}: ${found} z 60`);
    longer.sort((a, b) => a - b);
    assert.ok(longer[longer.length >> 1]! < 1.7, `${name}: zwykle ${longer[longer.length >> 1]} razy dalej`);
  }
});

test('po kawałku wychodzi to samo, co naraz', async () => {
  const [once, softly] = [openStreets(skoczow), await openStreetsSoftly(skoczow)];
  assert.deepEqual([softly.graph.long.length, softly.graph.x.length, softly.graph.names], [once.graph.long.length, once.graph.x.length, once.graph.names]);
});
