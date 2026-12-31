import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOG } from '../config/business';
import { KRAKOW } from './cities';
import { distanceM } from './geo';
import { cellOf, edges, keyOf, lightOn, metresFrom, openPlates, PLATE_M, plateAt, platesAround, REPEAT, toneOf } from './ice';
import { pack, unpack, walk, type Trail } from './trail';

const here = KRAKOW.center;
const away = (north: number, east: number) => ({ lat: here.lat + north / 111_195, lng: here.lng + east / (111_195 * Math.cos((here.lat * Math.PI) / 180)) });

test('lód: tafle pasują do siebie bez szpar i bez zakładek, także na szwie wzoru', () => {
  let area = 0;
  for (let j = 0; j < REPEAT; j++) {
    for (let i = 0; i < REPEAT; i++) {
      const { rim, beside, x, y } = plateAt(i, j);
      assert.ok(rim.length >= 6 && rim.length === beside.length);
      let twice = 0;
      for (let k = 0; k < rim.length; k += 2) {
        const next = (k + 2) % rim.length;
        const [ax, ay, bx, by] = [rim[k]!, rim[k + 1]!, rim[next]!, rim[next + 1]!];
        twice += ax * by - bx * ay;
        // The middle lies inside, or the pieces would cover one another.
        assert.ok((bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0, `${i} ${j}`);
        const [di, dj] = [beside[k]!, beside[k + 1]!];
        assert.ok(di || dj);
        const other = plateAt(i + di, j + dj);
        const back = other.beside.findIndex((value, n) => n % 2 === 0 && value === -di && other.beside[n + 1] === -dj);
        // A side shorter than half a metre may be lost in rounding.
        if (Math.hypot(bx - ax, by - ay) < 0.5) continue;
        assert.ok(back >= 0, 'the other plate knows this one');
        const end = (back + 2) % other.rim.length;
        assert.ok(Math.hypot(other.rim[back]! + di * PLATE_M - bx, other.rim[back + 1]! + dj * PLATE_M - by) < 0.3);
        assert.ok(Math.hypot(other.rim[end]! + di * PLATE_M - ax, other.rim[end + 1]! + dj * PLATE_M - ay) < 0.3);
      }
      area += twice / 2;
    }
  }
  assert.ok(Math.abs(area / (REPEAT * PLATE_M) ** 2 - 1) < 0.001);
  assert.deepEqual(plateAt(-1, REPEAT + 3), plateAt(REPEAT - 1, 3));
});

test('lód: numer tafli wraca do niej samej, także na ujemnych polach', () => {
  for (const [i, j] of [[0, 0], [-1, 5], [4095, -4096], [-300, -7]] as const) assert.deepEqual(cellOf(keyOf(i, j)), [i, j]);
});

test('lód: wokół lokalu znika tyle, ile mówi kontrakt, a brzeg idzie po taflach', () => {
  const at = away(420, -260);
  const open = platesAround(here, at);
  const middle = metresFrom(here)(at);
  for (const key of open) {
    const [i, j] = cellOf(key);
    const { x, y } = plateAt(i, j);
    assert.ok(Math.hypot(i * PLATE_M + x - middle.x, j * PLATE_M + y - middle.y) < FOG.clearRadiusM);
  }
  const whole = (Math.PI * FOG.clearRadiusM ** 2) / PLATE_M ** 2;
  assert.ok(Math.abs(open.size / whole - 1) < 0.2, `${open.size} tafli`);
  assert.deepEqual(openPlates(here, [at]), open);
  const inside = (x: number, y: number) => [...open].some((key) => {
    const [i, j] = cellOf(key);
    const { rim } = plateAt(i, j);
    return rim.every((_, k) => k % 2 || (rim[(k + 2) % rim.length]! - rim[k]!) * (y - j * PLATE_M - rim[k + 1]!) - (rim[(k + 3) % rim.length]! - rim[k + 1]!) * (x - i * PLATE_M - rim[k]!) > -0.5);
  });
  let [teeth, south, sum] = [0, 0, 0];
  const ends = new Map<string, number>();
  edges(open, (i, j) => open.has(keyOf(i, j)), (_ax, _ay, _bx, _by, tx, ty) => {
    teeth += 1;
    assert.ok(inside(tx, ty), 'a tooth stands in the opening');
  }, (ax, ay, bx, by, below) => {
    for (const [x, y] of [[ax, ay], [bx, by]] as const) ends.set(`${x.toFixed(1)} ${y.toFixed(1)}`, (ends.get(`${x.toFixed(1)} ${y.toFixed(1)}`) ?? 0) + 1);
    if (!below) return;
    south += 1;
    sum += (ay + by) / 2;
  });
  assert.ok(teeth > 12 && south > 4);
  assert.ok([...ends.values()].every((times) => times % 2 === 0), 'the edge has no beginning and no end');
  assert.ok(sum / south < middle.y - FOG.clearRadiusM / 3, 'the ice whose thickness is seen stands north of the opening');
});

test('lód: tafle różnią się jasnością, światło pada od północnego zachodu', () => {
  const tones = new Map<number, number>();
  for (let id = 0; id < REPEAT ** 2; id++) {
    const tone = toneOf(plateAt(id % REPEAT, Math.floor(id / REPEAT)).luck);
    tones.set(tone, (tones.get(tone) ?? 0) + 1);
  }
  assert.equal(tones.size, 4);
  assert.ok([...tones.values()].every((count) => count > REPEAT ** 2 / 8), 'none of the tones is rare');
  assert.equal(lightOn(0, 0, 1, 0), 1, 'the side turned north');
  assert.ok(lightOn(0, 1, 0, 0) > 0, 'west');
  assert.ok(lightOn(0, 0, 0, 1) < 0, 'east');
  assert.equal(lightOn(1, 0, 0, 0), -1, 'south');
});

test('lód: przejście odsłania drogę, nie tylko jej końce', () => {
  const [from, to] = [away(0, 0), away(0, 600)];
  const open = openPlates(here, [], [[from, to]]);
  for (let m = 0; m <= 600; m += 50) {
    const { x, y } = metresFrom(here)(away(0, m));
    let [nearest, under] = [Infinity, 0];
    for (let i = -3; i < 12; i++) {
      for (let j = -3; j < 4; j++) {
        const plate = plateAt(i, j);
        const far = Math.hypot(i * PLATE_M + plate.x - x, j * PLATE_M + plate.y - y);
        if (far < nearest) [nearest, under] = [far, keyOf(i, j)];
      }
    }
    assert.ok(open.has(under), `the plate under the foot after ${m} m`);
  }
  assert.equal(openPlates(here, []).size, 0);
});

test('ścieżka: zapisuje tylko to, co telefon naprawdę widział', () => {
  const step = (north: number, east: number, accuracyM = 10) => ({ ...away(north, east), accuracyM });
  let trail: Trail = walk([], step(0, 0), Infinity);
  trail = walk(trail, step(0, 20), 10_000);
  trail = walk(trail, step(0, 40), 10_000);
  assert.deepEqual(trail.map((line) => line.length), [3]);
  assert.equal(walk(trail, step(0, 45), 5_000), trail, 'standing');
  assert.equal(walk(trail, step(0, 90, 80), 5_000), trail, 'a position that says nothing');
  assert.deepEqual(walk(trail, step(0, 900), 60_000).map((line) => line.length), [3, 1], 'a jump');
  assert.deepEqual(walk(trail, step(0, 140), 5_000).map((line) => line.length), [3, 1], 'a tram');
  assert.deepEqual(walk(trail, step(0, 70), 600_000).map((line) => line.length), [3, 1], 'a pause');
  const late = walk(walk(trail, step(0, 900), 60_000), step(0, 2_000), 60_000);
  assert.deepEqual(late.map((line) => line.length), [3, 1], 'one point is no walk');
});

test('ścieżka: mieści się w telefonie i wraca taka sama', () => {
  let trail: Trail = [];
  for (let i = 0; i < 3_100; i++) trail = walk(trail, { ...away(i * 5, (i % 40) * 15), accuracyM: 5 }, 12_000);
  const count = trail.reduce((sum, line) => sum + line.length, 0);
  assert.ok(count > 2_000 && count <= 2_800, `${count}`);
  const text = pack(trail);
  assert.ok(text.length < 40_000, `${text.length}`);
  const again = unpack(text);
  assert.equal(again.length, trail.length);
  again.forEach((line, i) => line.forEach((point, k) => assert.ok(distanceM(point, trail[i]![k]!) < 1.5)));
  assert.deepEqual(unpack(''), []);
  assert.deepEqual(unpack('co to jest'), []);
});
