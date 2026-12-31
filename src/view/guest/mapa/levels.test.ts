import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INSIDE, LAST, SWEEP, turnAt, turnBy, wayTo, zoomAt, ZOOMS } from './levels';

test('zoom and turn are two names of one thing', () => {
  for (const [i, zoom] of ZOOMS.entries()) assert.ok(Math.abs(zoomAt(i) - zoom) < 1e-9 && Math.abs(turnAt(zoom) - i) < 1e-9);
  for (let t = 0; t <= LAST; t += 0.17) assert.ok(Math.abs(turnAt(zoomAt(t)) - t) < 1e-9);
  assert.equal(turnAt(5), 0);
  assert.equal(turnAt(22), LAST);
});

test('one movement of a thumb reaches both ends, from any place on a low phone too', () => {
  for (const from of [0, 0.6, 1.5, 3]) {
    for (const room of [{ up: 300, down: 300 }, { up: 180, down: 90 }, { up: 60, down: 200 }]) {
      assert.equal(turnBy(from, -room.up, { ...room }) >= LAST + INSIDE - 1e-9 || room.up > SWEEP, true, `${from} up ${room.up}`);
      assert.ok(turnBy(from, room.down, room) <= 1e-9 || room.down > SWEEP, `${from} down ${room.down}`);
    }
  }
  // Never faster than it has to be.
  assert.ok(Math.abs(turnBy(0, -100, { up: 600, down: 100 }) - 100 / (SWEEP / (LAST + INSIDE))) < 1e-9);
});

test('the camera goes to the place and comes back by the same way', () => {
  const from = { lat: 50.06, lng: 19.94, zoom: 13 };
  const to = { lat: 50.05, lng: 19.95 };
  assert.deepEqual(wayTo(from, to, 13), from);
  const door = wayTo(from, to, 18.2);
  assert.ok(Math.abs(door.lat - to.lat) < 1e-9 && Math.abs(door.lng - to.lng) < 1e-9);
  let before = Infinity;
  for (let zoom = 13; zoom <= 18.2; zoom += 0.1) {
    const at = wayTo(from, to, zoom);
    const px = Math.abs(at.lat - to.lat) * 2 ** zoom;
    assert.ok(px <= before + 1e-9, 'the place never runs away from the middle');
    before = px;
  }
  assert.deepEqual(wayTo(from, to, 12.4), { ...from, zoom: 12.4 });
});
