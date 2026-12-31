import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POURS, pulled, type Glass } from './pour';

/** The corners and the middle of the glass, a pixel inside. */
const spots = ({ w, h }: Glass) => [[1, 1], [w - 1, 1], [1, h - 1], [w - 1, h - 1], [w / 2, h / 2], [w * 0.2, h * 0.7], [w * 0.8, h * 0.3]] as const;
const glass = (w: number, h: number): Glass => ({ w, h, sign: { x: w / 2, y: 34 }, pin: { x: w * 0.58, y: h * 0.6, s: 74 }, stand: { x: w * 0.7, y: h * 0.45 }, seam: h * 0.68, table: { x: w / 2, y: h * 0.55 }, shell: h * 0.56 });
/** Curves as short straight lines, then: how often does the outline go around the spot. */
function rings(d: string): [number, number][][] {
  const out: [number, number][][] = [];
  let ring: [number, number][] = [];
  for (const [, op, rest] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = rest!.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (n.some(Number.isNaN)) throw new Error(d);
    const from = ring.at(-1) ?? [0, 0];
    if (op === 'M') { ring = [[n[0]!, n[1]!]]; out.push(ring); }
    if (op === 'L') for (let i = 0; i < n.length; i += 2) ring.push([n[i]!, n[i + 1]!]);
    if (op === 'Q') for (let t = 0.125; t <= 1; t += 0.125) ring.push([0, 1].map((k) => (1 - t) ** 2 * from[k]! + 2 * t * (1 - t) * n[k]! + t * t * n[2 + k]!) as [number, number]);
    if (op === 'C') for (let t = 0.125; t <= 1; t += 0.125) ring.push([0, 1].map((k) => (1 - t) ** 3 * from[k]! + 3 * t * (1 - t) ** 2 * n[k]! + 3 * t * t * (1 - t) * n[2 + k]! + t ** 3 * n[4 + k]!) as [number, number]);
  }
  return out;
}
function covers(d: string, x: number, y: number): boolean {
  let turns = 0;
  for (const ring of rings(d)) ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length]!;
    if (ay <= y !== by <= y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) turns += by > ay ? 1 : -1;
  });
  return turns !== 0;
}

for (const [w, h] of [[320, 568], [390, 844], [430, 932]] as const) {
  const at = glass(w, h);
  POURS.forEach((pour, i) => {
    test(`przejście ${i + 1} na ${w} px: z niczego, coraz więcej, aż po cały ekran`, () => {
      const count = (part: number) => {
        let [n, all] = [0, 0];
        for (let x = 5; x < w; x += 16) for (let y = 5; y < h; y += 22) { all++; if (covers(pour(part, at), x, y)) n++; }
        return n / all;
      };
      assert.ok(count(0.001) < 0.03, `na starcie ${count(0.001)}`);
      [0.15, 0.3, 0.5, 0.7, 0.85].map(count).reduce((before, now) => { assert.ok(now > before, `${now} po ${before}`); return now; }, 0);
      for (const [x, y] of spots(at)) assert.ok(covers(pour(0.9999, at), x, y), `dziura na końcu w ${x}, ${y}`);
    });
  });
  test(`górka na ${w} px: krawędź koloru idzie pod palcem`, () => {
    const rest = h - 96;
    for (const part of [0.2, 0.5, 0.8]) {
      const peak = rest + (-30 - rest) * part;
      assert.ok(covers(pulled(part, at, rest, w / 2), w / 2, peak + 8));
      assert.ok(!covers(pulled(part, at, rest, w / 2), w / 2, peak - 6));
    }
    for (const [x, y] of spots(at)) assert.ok(covers(pulled(1, at, rest, w * 0.3), x, y));
  });
}
