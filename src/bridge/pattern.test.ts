import assert from 'node:assert/strict';
import { test } from 'node:test';
import { androidTap, forAndroid, iosTap, isTooLate, PatternPlayer, readPattern, type HapticStep, type Step } from './pattern';

/** A clock whose timers wake only on whole frames, like the phone's. */
function stage(frame = 1) {
  let now = 0;
  let timers: { at: number; then: () => void }[] = [];
  const log: string[] = [];
  const cuts: string[][] = [];
  const player = new PatternPlayer({
    now: () => now,
    wait(ms, then) {
      const timer = { at: Math.ceil((now + ms) / frame) * frame, then };
      timers.push(timer);
      return () => (timers = timers.filter((t) => t !== timer));
    },
    haptic: (step) => log.push(`${Math.round(now)} ${step.type}`),
    sound: (step) => log.push(`${Math.round(now)} ~${step.sound}`),
    cut: (names) => cuts.push(names),
  });
  return {
    player,
    log,
    cuts,
    timers: () => timers.length,
    /** `hang`: nothing runs until the end, like a blocked thread. */
    pass(ms: number, hang = false) {
      const end = now + ms;
      if (hang) now = end;
      for (;;) {
        const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        timers = timers.filter((t) => t !== next);
        now = Math.max(now, next.at);
        next.then();
      }
      now = end;
    },
  };
}
const ramp: Step[] = [0, 100, 200, 300].map((t) => ({ t, type: 'light' }));

test('the first step fires before play() returns, nothing waits for a timer', () => {
  const s = stage();
  s.player.play([{ t: 0, type: 'rigid' }, { t: 0, sound: 'stamp' }]);
  assert.deepEqual(s.log, ['0 rigid', '0 ~stamp']);
  assert.equal(s.timers(), 0);
});

test('on a 60 Hz timer every step lands within half a frame and errors do not add up', () => {
  const s = stage(1000 / 60);
  const steps: Step[] = Array.from({ length: 40 }, (_, i) => ({ t: i * 37, type: 'light' }));
  s.player.play(steps);
  s.pass(2000);
  assert.equal(s.log.length, 40);
  s.log.forEach((line, i) => assert.ok(Math.abs(parseInt(line) - i * 37) <= 9, `${line}, wanted ${i * 37}`));
});

test('a released hold goes silent at once and its sound is cut', () => {
  const s = stage();
  s.player.play([{ t: 0, sound: 'charge' }, ...ramp, { t: 400, sound: 'stamp' }], 'hold');
  s.pass(150);
  s.player.stop('hold');
  s.pass(1000);
  assert.deepEqual(s.log.map((l) => l.split(' ')[1]), ['~charge', 'light', 'light']);
  assert.deepEqual(s.cuts, [['charge']]);
  assert.equal(s.timers(), 0);
  assert.equal(s.player.busy, false);
});

test('stopping one pattern leaves the other playing, stopping without a name ends all', () => {
  const s = stage();
  s.player.play(ramp, 'a');
  s.player.play(ramp, 'b');
  s.player.stop('a');
  s.pass(100);
  assert.equal(s.log.length, 3);
  s.player.stop();
  s.pass(1000);
  assert.equal(s.log.length, 3);
});

test('a new pattern replaces the old one, a single tap does not', () => {
  const s = stage();
  s.player.play(ramp);
  s.player.play([{ t: 0, type: 'selection' }]);
  s.pass(110);
  assert.deepEqual(s.log.map((l) => l.split(' ')[1]), ['light', 'selection', 'light']);
  s.player.play([{ t: 0, type: 'heavy' }, { t: 50, type: 'heavy' }]);
  s.pass(1000);
  assert.equal(s.log.filter((l) => l.endsWith('light')).length, 2);
  assert.equal(s.log.filter((l) => l.endsWith('heavy')).length, 2);
});

test('after a hang the missed steps become one tap, the strongest, and stale sounds stay silent', () => {
  const s = stage();
  s.player.play([{ t: 0, type: 'light' }, { t: 50, type: 'heavy' }, { t: 60, sound: 'coin' }, { t: 100, type: 'light' }, { t: 600, type: 'success' }]);
  s.pass(500, true);
  assert.deepEqual(s.log, ['0 light', '500 heavy']);
  s.pass(200);
  assert.equal(s.log.length, 3);
});

test('a pattern is sorted, silence is dropped, taps closer than the motor can follow are merged', () => {
  assert.deepEqual(
    readPattern([
      { t: 100, type: 'medium' },
      { t: 0, type: 'light', intensity: 0 },
      { t: 110, type: 'heavy', intensity: 7 },
      { t: 111, sound: 'tick', volume: 0.5 },
      { t: 112, type: 'selection' },
    ]),
    [
      { t: 100, type: 'heavy', intensity: 1 },
      { t: 111, sound: 'tick', volume: 0.5 },
    ],
  );
});

test('anything that is not a pattern is refused whole', () => {
  const bad: unknown[] = [
    null,
    {},
    'heavy',
    [null],
    [{ type: 'heavy' }],
    [{ t: -1, type: 'heavy' }],
    [{ t: NaN, type: 'heavy' }],
    [{ t: Infinity, type: 'heavy' }],
    [{ t: 0, type: 'constructor' }],
    [{ t: 0, sound: '../x' }],
    [{ t: 0, type: 'heavy', intensity: '1' }],
    [{ t: 0, type: 'heavy', intensity: NaN }],
    [{ t: 15_001, type: 'heavy' }],
    Array.from({ length: 257 }, () => ({ t: 0, type: 'light' })),
  ];
  for (const value of bad) assert.equal(readPattern(value), null, JSON.stringify(value)?.slice(0, 80));
  assert.deepEqual(readPattern([]), []);
});

test('a lower intensity never feels stronger, on any phone', () => {
  const order: Record<string, number> = {
    selection: 0, light: 1, soft: 1, medium: 2, rigid: 2, heavy: 3,
    'clock-tick': 0, 'context-click': 1, 'virtual-key': 2, 'long-press': 3,
  };
  for (const type of ['selection', 'light', 'medium', 'heavy', 'soft', 'rigid'] as HapticStep['type'][]) {
    let ios = -1;
    let android = -1;
    for (let i = 1; i <= 20; i++) {
      const step = { t: 0, type, intensity: i / 20 };
      const tap = iosTap(step);
      const onIos = order[tap.call === 'impact' ? tap.style : tap.call] ?? NaN;
      const onAndroid = order[androidTap(step, 34)] ?? NaN;
      assert.ok(onIos >= ios && onAndroid >= android, `${type} ${i / 20}`);
      [ios, android] = [onIos, onAndroid];
    }
  }
});

test('Android gets the rhythm of success, and nothing its version does not know', () => {
  const steps = forAndroid([{ t: 0, type: 'success' }, { t: 500, type: 'error' }, { t: 900, sound: 'coin' }], 29);
  assert.deepEqual(steps.map((s) => s.t), [0, 110, 500, 590, 680, 900]);
  assert.equal(androidTap({ t: 0, type: 'error' }, 29), 'long-press');
  assert.equal(androidTap({ t: 0, type: 'error' }, 30), 'reject');
});

test('a tooth that comes too late is left out, an event never is', () => {
  const tooth: Step[] = [{ t: 0, type: 'selection' }, { t: 0, sound: 'tick' }];
  assert.equal(isTooLate(tooth, 40), false);
  assert.equal(isTooLate(tooth, 140), true);
  assert.equal(isTooLate([{ t: 0, type: 'success' }], 900), false);
  assert.equal(isTooLate([{ t: 0, type: 'selection' }, { t: 36, type: 'rigid' }], 900), false);
});
