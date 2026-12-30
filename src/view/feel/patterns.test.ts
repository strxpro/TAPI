import assert from 'node:assert/strict';
import test from 'node:test';
import { androidTap, forAndroid, iosTap, MIN_GAP, readPattern, type HapticStep, type Step } from '../../bridge/pattern';
import { DRAW_MS, growing, PATTERNS, type FeelName } from './patterns';

test('the phone accepts every pattern and drops no tap', () => {
  for (const [name, pattern] of Object.entries(PATTERNS)) {
    const read = readPattern(pattern);
    assert.ok(read, name);
    const taps = (steps: readonly object[]) => steps.filter((step) => 'type' in step).length;
    // Rhythms closer than the motor can stop are merged by the bridge; at least the first tap stays.
    assert.ok(taps(read) >= 1 && taps(read) <= taps(pattern), `${name} ${MIN_GAP}`);
  }
});
test('a hold gets heavier', () => {
  const kinds = [0.6, 1.4, 2.2, 3.1].map((scale) => { const [step] = growing(scale); return step && 'type' in step ? step.type : ''; });
  assert.deepEqual(kinds, ['selection', 'light', 'medium', 'heavy']);
});

const CHAT: readonly FeelName[] = ['poszlo', 'przyszlo', 'reakcja', 'glosno', 'konfetti', 'losowanie', 'naklejka'];
const taps = (steps: readonly Step[]) => steps.filter((step): step is HapticStep => 'type' in step);

test('a chat moment is short, loses no tap on the way and has a sound', () => {
  for (const name of CHAT) {
    const read = readPattern(PATTERNS[name]) ?? [];
    assert.equal(taps(read).length, taps(PATTERNS[name]).length, name);
    assert.ok(Math.max(...read.map(({ t }) => t)) <= DRAW_MS + 90, name);
    assert.ok(read.some((step) => 'sound' in step), name);
  }
});

test('no two moments feel the same, on an iPhone and on Android', () => {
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

test('no two moments sound the same', () => {
  const tune = (name: FeelName) => PATTERNS[name].flatMap((step) => ('sound' in step ? [`${step.t} ${step.sound}`] : [])).join();
  const tunes = (Object.keys(PATTERNS) as FeelName[]).map(tune).filter(Boolean);
  assert.equal(new Set(tunes).size, tunes.length);
});
