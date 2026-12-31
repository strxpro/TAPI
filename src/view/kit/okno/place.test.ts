import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beyond, cutSpot, inFrame, OUT, outside, photoSpot, POSE, seat, type Pose, type Scene } from './place';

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
  const whole = outside(box, { ...scene, cut: { ratio: 1, at: { x: 0.2, y: 0.2, w: 0.5 } } });
  assert.ok(whole && whole.right > box.x + box.w && whole.left < box.x && whole.top < box.y);
});

test('a thing from its own photo comes out of the frame by no more than 6 % of the window, or it stops at the frame', () => {
  for (const box of [{ x: 10, y: 20, w: 100, h: 104.5 }, { x: 0, y: 0, w: 240, h: 330 }])
    for (const ratio of [0.56, 0.7, 1, 1.5])
      for (const zoom of [1, 2, 3])
        for (const [x, y, w, own] of [[0.07, 0.26, 0.86, 0.9], [0.3, 0.3, 0.4, 1.4], [0.1, 0.02, 0.5, 0.5], [0, 0.4, 1, 1.2], [0.6, 0.6, 0.3, 1]] as const) {
          const scene: Scene = { ratio, focal: { x: 0.5, y: 0.5 }, zoom, cut: { ratio: own, at: { x, y, w } } };
          const at = cutSpot(box, scene, photoSpot(box, scene, 0), 0);
          const held = outside(box, scene)!;
          const most = box.w * OUT * 1.2;
          const seen = JSON.stringify({ box, ratio, zoom, x, y, at, held });
          assert.ok(Math.max(at.x, held.left) >= box.x - most, seen);
          assert.ok(Math.min(at.x + at.w, held.right) <= box.x + box.w + most, seen);
          assert.ok(Math.max(at.y, held.top) >= box.y - most, seen);
          assert.ok(held.low.left < box.y + box.h && held.low.right < box.y + box.h, seen);
        }
});

test('a thing from another photo finds a place in the window, however it was put', () => {
  const asked: Pose[] = [POSE.pin, [0.24, 0.78, 0.74], [0.5, 0.78, 1.16], [0.78, 0.76, 0.82], [0.56, 0.74, 1.2], [1.4, 1.2, 0.3], [0.5, 0.5, 3]];
  for (const tall of [23 / 22, 1.16, 1.5, 1.9])
    for (const ratio of [0.5, 1, 1.6])
      for (const pose of asked) {
        const [x, y, w] = seat(pose, ratio, tall);
        const seen = JSON.stringify({ tall, ratio, pose, at: [x, y, w] });
        for (let i = 0; i < 24; i++) {
          const angle = (i / 24) * 2 * Math.PI;
          assert.ok(beyond(x + (Math.cos(angle) * w) / 2, y * tall + (Math.sin(angle) * w) / ratio / 2, tall)[0] <= OUT + 0.005, seen);
        }
        assert.ok(w >= Math.min(pose[2] * 0.9, 0.45), `too small: ${seen}`);
      }
  assert.deepEqual(seat([0.5, 0.5, 0.5], 1, 1.16), [0.5, 0.5, 0.5], 'what fits stays where it was put');
});

test('in a low frame on a page nothing touches the edge of the screen or the name above', () => {
  const box = { x: 0, y: 0, w: 350, h: 230 };
  const most = OUT * box.w + 0.01;
  for (const ratio of [0.5, 0.8, 1, 1.6])
    for (const [x, y, w] of [[0.38, 0.62, 1.2], [0.72, 0.55, 1.1], [0.5, 0.6, 0.98], [0.5, 0.1, 0.7]] as const) {
      const asked = { x: (x - w / 2) * box.w, y: y * box.h - (w * box.w) / ratio / 2, w: w * box.w };
      const at = inFrame(box, asked, ratio);
      const seen = JSON.stringify({ ratio, asked, at });
      assert.ok(at.x >= -most && at.x + at.w <= box.w + most && at.y >= -most, seen);
      assert.ok(at.y < box.h * 0.6 && at.y + at.w / ratio > box.h * 0.4, seen);
    }
  // From its own photograph it cannot be moved: too tall, and it stays inside; a little over the edge, and it peeps out.
  const scene: Scene = { ratio: 1.5, focal: { x: 0.5, y: 0.5 }, cut: { ratio: 0.6, at: { x: 0.3, y: 0.1, w: 0.4 } } };
  const held = outside(box, scene, 1, { x: 60, y: -90, w: 230 })!;
  assert.deepEqual([held.left, held.right, held.top, held.low.left, held.low.right], [0, box.w, 0, 0, 0]);
  assert.ok(outside(box, scene, 1, { x: 60, y: -12, w: 230 })!.top < 0);
});

test('a low frame shows the whole thing, or its top when the photograph leaves no choice', () => {
  for (const [w, h] of [[350, 230], [320, 125], [380, 290]] as const)
    for (const ratio of [0.66, 0.75, 1, 1.5])
      for (const [x, y, wide, own] of [[0.3, 0.3, 0.35, 0.5], [0.1, 0.35, 0.8, 1], [0.05, 0.4, 0.9, 1.5]] as const) {
        const box = { x: 0, y: 0, w, h };
        const scene: Scene = { ratio, focal: { x: 0.5, y: 0.5 }, cut: { ratio: own, at: { x, y, w: wide } } };
        const photo = photoSpot(box, scene, 0.93, true);
        const at = cutSpot(box, scene, photo, 0.93);
        const seen = JSON.stringify({ w, h, ratio, own, photo, at });
        assert.ok(photo.x <= 0.01 && photo.y <= 0.01 && photo.x + photo.w >= w - 0.01 && photo.y + photo.w / ratio >= h - 0.01, seen);
        assert.ok(at.y >= -OUT * w && at.y <= h * 0.5, seen);
      }
});
