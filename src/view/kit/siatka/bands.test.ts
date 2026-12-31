import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Box } from '../../motion/body';
import { boxesOf, GAP, lay, plan, widths, type Wielkosc } from './bands';

const SIZES: (Wielkosc | undefined)[] = ['s', 'm', 'l', 'wysokie', 'szerokie', undefined];
/** The same mess every time. */
function* messes(count: number): Generator<(Wielkosc | undefined)[]> {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < count; i++) {
    const auto = next(4) === 0;
    yield Array.from({ length: 1 + next(23) }, () => (auto ? undefined : SIZES[next(SIZES.length)]));
  }
}
const area = (boxes: readonly Box[]) => boxes.reduce((sum, { w, h }) => sum + (w + GAP) * (h + GAP), 0);
const apart = (a: Box, b: Box) => a.x + a.w + GAP <= b.x + 0.01 || b.x + b.w + GAP <= a.x + 0.01 || a.y + a.h + GAP <= b.y + 0.01 || b.y + b.h + GAP <= a.y + 0.01;

test('whatever sizes come, nothing overlaps and there is no hole', () => {
  for (const sizes of messes(400)) {
    for (const W of [280, 288, 350, 398]) {
      const bands = plan(sizes);
      const { bands: laid, height } = lay(bands, W, () => 120);
      const boxes = boxesOf(laid, W);
      assert.equal(boxes.filter(Boolean).length, sizes.length);
      assert.ok(Math.abs(area(boxes) - (W + GAP) * (height + GAP)) < 0.5, `a hole in ${sizes.join(' ')}`);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(apart(a, b), `an overlap in ${sizes.join(' ')}`)));
      assert.deepEqual(widths(bands, W), boxes.map(({ w }) => w));
      assert.ok(boxes.every(({ w }) => w >= Math.min(122, (W - GAP) / 2)));
    }
  }
});

test('the order stays: nobody stands above or to the left of all who come before', () => {
  for (const sizes of messes(200)) assert.deepEqual(plan(sizes).flatMap(({ cols }) => cols.flat()).sort((a, b) => a - b), sizes.map((_, i) => i));
  for (const sizes of messes(200)) {
    const bands = plan(sizes);
    bands.forEach((band, b) => b && assert.equal(Math.min(...band.cols.flat()), Math.max(...bands[b - 1]!.cols.flat()) + 1));
  }
});

test('a small one is never left alone beside others, a large one always is', () => {
  for (const sizes of messes(300)) {
    if (sizes.includes(undefined)) continue;
    const bands = plan(sizes);
    bands.forEach(({ cols }, b) => {
      const all = cols.flat();
      if (all.some((i) => sizes[i] === 'l' || sizes[i] === 'szerokie')) assert.equal(all.length, 1);
      else if (all.length === 1 && b) assert.equal(bands[b - 1]!.cols.length, 1, sizes.join(' '));
    });
  }
});

test('without wishes a grid is not a wall of equal tiles', () => {
  for (const n of [3, 5, 8, 12, 23]) {
    const { bands } = lay(plan(Array.from({ length: n }, () => undefined)), 350, () => 100);
    const shapes = new Set(boxesOf(bands, 350).map(({ w, h }) => `${w}x${h}`));
    assert.ok(shapes.size >= Math.min(n, 5) - 1, `${n}: ${[...shapes].join(' ')}`);
  }
});

test('a field is as high as its letters need', () => {
  const sizes: Wielkosc[] = ['s', 's', 'wysokie', 's', 's', 'szerokie'];
  const need = (i: number) => (i === 4 ? 260 : i === 1 ? 300 : 110);
  const { bands } = lay(plan(sizes), 288, need, 1.3);
  boxesOf(bands, 288).forEach(({ h }, i) => assert.ok(h >= need(i), `${i}: ${h}`));
});

test('a held field takes from its neighbours: the gaps stay, the whole stays', () => {
  for (const sizes of messes(60)) {
    const { bands } = lay(plan(sizes), 350, () => 120);
    const rest = boxesOf(bands, 350);
    sizes.forEach((_, i) => {
      for (const [x, y] of [[0, 0], [24, 0], [-24, 6], [0, -8]] as const) {
        const boxes = boxesOf(bands, 350, { i, amount: 1, x, y });
        boxes.forEach((a, k) => boxes.slice(k + 1).forEach((b) => assert.ok(apart(a, b))));
        assert.ok(boxes.every(({ x: left, w, h }) => left >= 0 && left + w <= 350.01 && w > 80 && h > 80));
      }
      const held = boxesOf(bands, 350, { i, amount: 1, x: 0, y: 0 });
      assert.ok(held[i]!.w * held[i]!.h > rest[i]!.w * rest[i]!.h);
      const moved = held.filter((box, k) => k !== i && JSON.stringify(box) !== JSON.stringify(rest[k])).length;
      assert.ok(moved <= 6, `${moved} moved in ${sizes.join(' ')}`);
    });
  }
});
