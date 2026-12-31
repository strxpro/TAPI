import assert from 'node:assert/strict';
import test from 'node:test';
import { placeOf, thingIn } from './cutout';
import type { Pixels } from './tint';

type Rgba = readonly [number, number, number, number];
function draw(width: number, height: number, at: (x: number, y: number) => Rgba): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(at(x, y), (y * width + x) * 4);
  return { data, width, height };
}
const NOTHING: Rgba = [0, 0, 0, 0];
/** A plate: rings of two colours with a mark on one side, so that it has a top and a size. `u`, `v`: −1…1 on it. */
const plate = (u: number, v: number): Rgba | null => {
  const r = Math.hypot(u, v);
  if (r > 1) return null;
  if (u > 0.2 && v < -0.2 && r < 0.75) return [40, 120, 60, 255];
  return r > 0.8 ? [240, 238, 230, 255] : r > 0.45 ? [200, 70, 40, 255] : [245, 200, 90, 255];
};
const wall = (x: number, y: number): Rgba => [150 + ((x * 7 + y * 3) % 23), 120 + ((x + y) % 11), 100, 255];

test('a photograph is not a thing, neither is a screen with round corners', () => {
  assert.equal(thingIn(draw(40, 40, wall)), null);
  assert.equal(thingIn(draw(40, 40, (x, y) => (x + y < 4 ? NOTHING : wall(x, y)))), null);
  assert.equal(thingIn(draw(40, 40, () => NOTHING)), null);
});

test('the empty edges are found', () => {
  assert.deepEqual(thingIn(draw(50, 40, (x, y) => (x >= 10 && x < 30 && y >= 5 && y < 35 ? [9, 9, 9, 255] : NOTHING))), { x: 10, y: 5, w: 20, h: 30 });
});

test('a thing finds its place in its own photograph, whatever its size', () => {
  for (const [cx, cy, r, side] of [[50, 60, 28, 96], [30, 40, 20, 60], [62, 80, 33, 80]] as const) {
    const photo = draw(96, 120, (x, y) => plate((x + 0.5 - cx) / r, (y + 0.5 - cy) / r) ?? wall(x, y));
    const thing = draw(side, side, (x, y) => plate(((x + 0.5) / side) * 2 - 1, ((y + 0.5) / side) * 2 - 1) ?? NOTHING);
    const at = placeOf(photo, thing);
    assert.ok(at, `not found: ${cx}, ${cy}, ${r}`);
    for (const [got, want] of [[at.x, (cx - r) / 96], [at.y, (cy - r) / 120], [at.w, (2 * r) / 96]] as const) assert.ok(Math.abs(got - want) < 0.02, `${got} is not ${want}`);
  }
});

test('a thing from another picture has no place in this one', () => {
  const photo = draw(96, 120, wall);
  assert.equal(placeOf(photo, draw(60, 60, (x, y) => plate((x + 0.5) / 30 - 1, (y + 0.5) / 30 - 1) ?? NOTHING)), null);
});
