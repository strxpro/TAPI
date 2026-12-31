import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apart, lay, play, type Puck } from './stol';

const sizes = (n: number) => Array.from({ length: n }, (_, i) => ({ rx: 58 + (i % 3) * 13, ry: 62 + (i % 2) * 16 }));
const clash = (all: readonly Puck[]) => all.some((one, i) => all.some((other, k) => k > i && apart(one, other) < 0.93));
const outside = (all: readonly Puck[], w: number, h: number) => all.some(({ x, y, rx, ry }) => x < rx - 0.5 || x > w - rx + 0.5 || y < ry - 0.5 || y > h - ry + 0.5);

test('rzeczy leżą obok siebie na każdym telefonie i przy każdej liczbie rodzajów', () => {
  for (const width of [320, 360, 390, 430]) for (let n = 1; n <= 9; n++) {
    const { all, h } = lay(sizes(n), width);
    assert.ok(!clash(all) && !outside(all, width, h), `${n} na ${width}`);
    assert.ok(h < 260 * Math.ceil(n / 2) + 40, `${n} na ${width}: ${h}`);
  }
});

test('rzucona rzecz popycha sąsiadów, nic nie wypada ze stołu i wszystko się zatrzymuje', () => {
  const { all, h } = lay(sizes(6), 390);
  const was = all.map(({ x, y }) => [x, y] as const);
  Object.assign(all[0]!, { vx: 2400, vy: 1500 });
  let still = false;
  let hit = 0;
  for (let i = 0; i < 600 && !still; i++) {
    const now = play(all, { w: 390, h }, 1 / 60, false);
    hit = Math.max(hit, now.hit);
    still = now.still;
    assert.ok(all.every(({ x, y, a }) => Number.isFinite(x + y + a)));
  }
  assert.ok(still && hit > 200 && !clash(all) && !outside(all, 390, h));
  assert.ok(all.filter(({ x, y }, i) => Math.hypot(x - was[i]![0], y - was[i]![1]) > 3).length > 1);
});

test('po wstrząsie od przewijania rzeczy wracają na swoje miejsca', () => {
  const { all, h } = lay(sizes(6), 390);
  for (const one of all) one.vy = 500;
  for (let i = 0; i < 900; i++) if (play(all, { w: 390, h }, 1 / 60, true).still) break;
  assert.ok(all.every(({ x, y, hx, hy }) => Math.hypot(x - hx, y - hy) < 3));
});
