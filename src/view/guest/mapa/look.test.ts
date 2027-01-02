import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookAt } from './look';
import { groundPx } from './minutes';

const HOME = { lat: 50.0619, lng: 19.9369 };
const ROOM = { width: 390, height: 330 };
/** So many metres east and north of home. */
const at = (east: number, north: number) => ({ lat: HOME.lat + north / 111_320, lng: HOME.lng + east / (111_320 * Math.cos((HOME.lat * Math.PI) / 180)) });
const px = (point: { lat: number; lng: number }, view: { lat: number; lng: number; zoom: number }) => {
  const ground = groundPx(view.lat, view.zoom);
  return { x: ((point.lng - view.lng) * 111_320 * Math.cos((view.lat * Math.PI) / 180)) / ground, y: ((view.lat - point.lat) * 111_320 * 0.72) / ground };
};

test('me and the nearest places are in the room', () => {
  const points = [at(120, 80), at(-200, 60), at(40, -260), at(310, 20), at(-90, 240)];
  const view = lookAt(points, HOME, ROOM);
  for (const point of [HOME, ...points]) {
    const { x, y } = px(point, view);
    assert.ok(Math.abs(x) <= ROOM.width / 2 - 29, `x ${x}`);
    assert.ok(y <= ROOM.height / 2 && y - 30 >= -ROOM.height / 2 - 1, `y ${y}`);
  }
});
test('two houses next to each other far away do not keep the map far away', () => {
  const near = lookAt([at(100, 0), at(0, 130), at(2400, 2000), at(2440, 2000)], HOME, ROOM);
  assert.ok(near.zoom > 15, `${near.zoom}`);
  const { x } = px(at(100, 0), near);
  assert.ok(Math.abs(x) < ROOM.width / 2);
});
test('one place, nobody on the map, a low room: still a number', () => {
  for (const view of [lookAt([HOME], null, ROOM), lookAt([HOME, HOME], HOME, { width: 320, height: 40 })]) assert.ok(Number.isFinite(view.zoom) && Number.isFinite(view.lat) && view.zoom <= 16.4);
});
