import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutSpot, outside, photoSpot, type Scene } from './place';

const PINS = [{ x: 0, y: 0, w: 96, h: 100 }, { x: 40, y: 80, w: 220, h: 400 }, { x: 0, y: 0, w: 390, h: 844 }];
const cut = { ratio: 0.89, at: { x: 0.07, y: 0.26, w: 0.93 } };

test('the photo covers the window at every moment, however close it looks', () => {
  for (const box of PINS)
    for (const ratio of [0.5, 0.75, 1, 1.8])
      for (const zoom of [undefined, 1, 1.6, 3])
        for (const focal of [{ x: 0, y: 0 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0.9 }])
          for (const thing of [null, cut])
            for (const part of [0, 0.3, 0.7, 1]) {
              const at = photoSpot(box, { ratio, focal, zoom, cut: thing }, part);
              const seen = JSON.stringify({ box, ratio, zoom, focal, part, at });
              assert.ok(at.x <= box.x + 0.01 && at.y <= box.y + 0.01, seen);
              assert.ok(at.x + at.w >= box.x + box.w - 0.01 && at.y + at.w / ratio >= box.y + box.h - 0.01, seen);
            }
});

test('a small window looks closer, the open one shows the same as without it', () => {
  const [pin, , screen] = PINS as [(typeof PINS)[0], (typeof PINS)[0], (typeof PINS)[0]];
  const scene: Scene = { ratio: 0.75, focal: { x: 0.5, y: 0.5 } };
  assert.ok(Math.abs(photoSpot(pin, { ...scene, zoom: 2 }, 0).w / photoSpot(pin, scene, 0).w - 2) < 0.001);
  assert.deepEqual(photoSpot(screen, { ...scene, zoom: 2 }, 1), photoSpot(screen, scene, 1));
});

test('a thing cut out of this photo lies exactly on itself', () => {
  for (const part of [0, 0.4, 1]) {
    const scene: Scene = { ratio: 0.8, focal: { x: 0.5, y: 0.5 }, zoom: 1.4, cut };
    const photo = photoSpot(PINS[1]!, scene, part);
    const at = cutSpot(PINS[1]!, scene, photo, part);
    assert.ok(Math.abs((at.x - photo.x) / photo.w - cut.at.x) < 1e-9 && Math.abs(at.w / photo.w - cut.at.w) < 1e-9);
  }
});

test('a thing cut off by the edge of its photo does not come out on that side', () => {
  const box = PINS[0]!;
  const scene: Scene = { ratio: 0.8, focal: { x: 0.5, y: 0.5 }, cut };
  assert.equal(outside(box, scene)?.right, box.x + box.w);
  assert.equal(outside(box, { ...scene, cut: { ratio: 1, at: { x: 0.2, y: 0.2, w: 0.5 } } }), null);
});
