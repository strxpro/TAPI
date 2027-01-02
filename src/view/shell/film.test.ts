import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Spring, SPRINGS } from '../motion/spring';
import { Film } from './film';

interface Roll { frames: Record<string, string[]>; how: { duration: number; easing: string; fill: string } }
/** A thing on the glass without the glass: it only remembers what it was told to play. */
function thing() {
  const player = { currentTime: 0, gone: false, cancel() { this.gone = true; } };
  const rolls: Roll[] = [];
  const style: Record<string, string> = { transform: '', opacity: '', translate: '' };
  const el = { style, animate(frames: Roll['frames'], how: Roll['how']) { rolls.push({ frames, how }); return player; } };
  return { el: el as unknown as HTMLElement, style, player, rolls };
}
function flight() {
  const spring = new Spring(0, SPRINGS.grow).to(100);
  const one = thing();
  const still = thing();
  const film = new Film([spring], [one.el, still.el], () => {
    one.style.transform = `translateX(${spring.p.toFixed(1)}px)`;
    still.style.transform = 'scale(1)';
  }, () => Math.abs(spring.p - 100) < 0.6 && Math.abs(spring.v) < 14);
  return { spring, one, still, film };
}

test('the whole way is written down at once, evenly, and only for what moves', () => {
  const { one, still, spring } = flight();
  const [roll] = one.rolls;
  assert.ok(roll);
  assert.deepEqual(Object.keys(roll.frames), ['transform']);
  assert.equal(still.rolls.length, 0);
  assert.equal(roll.how.easing, 'linear');
  const places = (roll.frames.transform ?? []).map((value) => Number.parseFloat(value.slice(11)));
  assert.equal(places[0], 0);
  assert.ok(Math.abs((places.at(-1) ?? 0) - 100) < 0.6);
  assert.equal(Math.round(roll.how.duration), Math.round(((places.length - 1) * 1000) / 60));
  // Until it is played everything stands where it began.
  assert.equal(spring.p, 0);
  assert.equal(one.style.transform, 'translateX(0.0px)');
  spring.stop();
});

test('a finger that catches it finds it where the eye does, with its speed', () => {
  const { one, spring, film } = flight();
  const places = one.rolls[0]?.frames.transform ?? [];
  one.player.currentTime = (6 * 1000) / 60;
  film.stop();
  assert.equal(one.style.transform, places[6]);
  assert.ok(spring.v > 100);
  assert.ok(one.player.gone);
  spring.stop();
});

test('it has arrived exactly when it has been played to its end', () => {
  const { one, spring, film } = flight();
  one.player.currentTime = one.rolls[0]?.how.duration ?? 0;
  film.sync();
  assert.ok(Math.abs(spring.p - 100) < 0.6);
  spring.stop();
});
