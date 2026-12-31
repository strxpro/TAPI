import assert from 'node:assert/strict';
import test from 'node:test';
import { tintOf, type Pixels } from './tint';

type Rgb = readonly [number, number, number];
const SIDE = 40;
/** A picture painted by a rule; `null` = nothing there. */
function draw(at: (x: number, y: number) => Rgb | null, width = SIDE, height = SIDE): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const color = at(x / width, y / height);
      if (color) data.set([...color, 255], (y * width + x) * 4);
    }
  return { data, width, height };
}
const between = (v: number | null, low: number, high: number) => assert.ok(v !== null && v >= low && v <= high, `${v} is not between ${low} and ${high}`);

const YELLOW: Rgb = [250, 208, 30];
const TEAL: Rgb = [20, 130, 125];
const GREY: Rgb = [128, 128, 130];
const SKIN: Rgb[] = [[255, 219, 172], [241, 194, 125], [224, 172, 105], [198, 134, 66], [141, 85, 36], [92, 56, 32]];
const WOOD: Rgb = [176, 138, 96];

test('the strongest colour, not the average one', () => {
  between(tintOf(draw(() => YELLOW)).hue, 85, 105);
  between(tintOf(draw((x) => (x < 0.6 ? YELLOW : GREY))).hue, 85, 105);
  // A quarter of teal between greys: the place is teal.
  between(tintOf(draw((x, y) => (x < 0.5 && y < 0.5 ? TEAL : GREY))).hue, 180, 205);
  between(tintOf(draw(() => [230, 30, 160])).hue, 340, 360);
});

test('red lies on both sides of zero and still comes out red', () => {
  const { hue } = tintOf(draw((x) => (x < 0.5 ? [225, 20, 90] : [230, 25, 45])));
  assert.ok(hue !== null && (hue > 350 || hue < 28), String(hue));
});

test('grey, black and white have no hue', () => {
  for (const color of [GREY, [0, 0, 0], [255, 255, 255], [246, 244, 240]] as Rgb[]) assert.equal(tintOf(draw(() => color)).hue, null);
});

test('no skin and no wood', () => {
  for (const color of [...SKIN, WOOD]) assert.equal(tintOf(draw(() => color)).hue, null, color.join());
  // A face in front of a teal wall: the wall decides, however much of the picture the face takes.
  between(tintOf(draw((x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.42 ? SKIN[1]! : TEAL))).hue, 180, 205);
});

test('a small red dot does not paint the place', () => {
  assert.equal(tintOf(draw((x, y) => (x < 0.1 && y < 0.1 ? [230, 20, 30] : GREY))).hue, null);
});

test('the window looks at the thing, not at the middle of the wall', () => {
  const { focal, zoom } = tintOf(draw((x, y) => (Math.hypot(x - 0.72, y - 0.3) < 0.14 ? [200, 40, 30] : [240, 238, 232])));
  assert.ok(Math.abs(focal.x - 0.72) < 0.04 && Math.abs(focal.y - 0.3) < 0.04, JSON.stringify(focal));
  assert.ok(zoom > 1.4 && zoom <= 1.8, String(zoom));
});

test('a busy or a plain picture is shown whole, from its middle', () => {
  assert.deepEqual(tintOf(draw(() => TEAL)).focal, { x: 0.5, y: 0.5 });
  const busy = tintOf(draw((x, y) => ((Math.floor(x * 10) + Math.floor(y * 10)) % 2 ? [20, 30, 60] : [240, 220, 120])));
  assert.equal(busy.zoom, 1);
  assert.ok(Math.abs(busy.focal.x - 0.5) < 0.08 && Math.abs(busy.focal.y - 0.5) < 0.08);
});

test('a thing on nothing: only what is there counts', () => {
  const { hue, focal, zoom } = tintOf(draw((x, y) => (Math.hypot(x - 0.3, y - 0.3) < 0.2 ? TEAL : null)));
  between(hue, 180, 205);
  assert.deepEqual({ focal, zoom }, { focal: { x: 0.5, y: 0.5 }, zoom: 1 });
  assert.deepEqual(tintOf(draw(() => null)), { hue: null, focal: { x: 0.5, y: 0.5 }, zoom: 1 });
});
