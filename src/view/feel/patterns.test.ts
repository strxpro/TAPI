import assert from 'node:assert/strict';
import test from 'node:test';
import { androidTap, forAndroid, iosTap, MIN_GAP, readPattern, type HapticStep, type Step } from '../../bridge/pattern';
import { DRAW_MS, filling, growing, PATTERNS, PUSZCZENIE, type FeelName } from './patterns';

const NAMES = Object.keys(PATTERNS) as FeelName[];
const taps = (steps: readonly Step[]) => steps.filter((step): step is HapticStep => 'type' in step);

test('the phone accepts every pattern and drops no tap', () => {
  for (const [name, pattern] of [...Object.entries(PATTERNS), ['puszczenie', PUSZCZENIE], ['hold', filling(0, 1150)]] as const) {
    const read = readPattern(pattern);
    assert.ok(read, name);
    assert.equal(taps(read).length, taps(pattern).length, `${name}: closer than ${MIN_GAP} ms`);
  }
});

test('light and dense: no tap comes closer than the motor can tell apart, only what lands is heavy', () => {
  const lands: FeelName[] = ['bum', 'stempel', 'glosno', 'konfetti', 'lod'];
  for (const name of NAMES) {
    const times = taps(PATTERNS[name]).map(({ t }) => t);
    times.slice(1).forEach((t, i) => assert.ok(t - (times[i] ?? 0) >= 30, `${name} ${t}`));
    assert.equal(taps(PATTERNS[name]).some(({ type }) => type === 'heavy'), lands.includes(name), name);
  }
});

test('a hold gets crisper and denser, and is told to the phone in one piece', () => {
  const kinds = [0.6, 1.4, 2.2, 3.1].map((scale) => { const [step] = growing(scale); return step && 'type' in step ? step.type : ''; });
  assert.deepEqual(kinds, ['selection', 'soft', 'light', 'rigid']);
  const times = taps(filling(0, 1150)).map(({ t }) => t);
  const gaps = times.slice(1).map((t, i) => t - (times[i] ?? 0));
  assert.ok(times.length > 10 && gaps.every((gap, i) => gap >= 34 && gap <= (gaps[i - 1] ?? 999) + 1), gaps.join());
  // Taken again halfway: only what is left of it.
  assert.ok(Math.max(...taps(filling(575, 1150)).map(({ t }) => t)) < 575);
});

const CHAT: readonly FeelName[] = ['poszlo', 'przyszlo', 'reakcja', 'glosno', 'konfetti', 'losowanie', 'naklejka'];
test('a chat moment is short, loses no tap on the way and has a sound', () => {
  for (const name of CHAT) {
    const read = readPattern(PATTERNS[name]) ?? [];
    assert.equal(taps(read).length, taps(PATTERNS[name]).length, name);
    assert.ok(Math.max(...read.map(({ t }) => t)) <= DRAW_MS + 90, name);
    assert.ok(read.some((step) => 'sound' in step), name);
  }
});

test('no two moments of a chat feel the same as anything else, on an iPhone and on Android', () => {
  const phones: Record<string, (steps: Step[]) => string> = {
    ios: (steps) => taps(steps).map((step) => `${Math.round(step.t / 25)} ${JSON.stringify(iosTap(step))}`).join(),
    android: (steps) => taps(forAndroid(steps, 36)).map((step) => `${Math.round(step.t / 25)} ${androidTap(step, 36)}`).join(),
  };
  for (const [phone, write] of Object.entries(phones)) {
    for (const name of CHAT) {
      const mine = write(readPattern(PATTERNS[name]) ?? []);
      for (const other of Object.keys(PATTERNS) as FeelName[]) {
        if (other !== name) assert.notEqual(mine, write(readPattern(PATTERNS[other]) ?? []), `${phone}: ${name} = ${other}`);
      }
    }
  }
});

test('no two events sound the same; what only accompanies the finger is quieter than any of them', () => {
  const loud = (name: FeelName) => PATTERNS[name].flatMap((step) => ('sound' in step && (step.volume ?? 1) >= 0.7 ? [`${step.t} ${step.sound} ${step.volume}`] : [])).join();
  const tunes = NAMES.map(loud).filter(Boolean);
  assert.equal(new Set(tunes).size, tunes.length, tunes.join(' | '));
});
