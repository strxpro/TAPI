import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SOUNDS, type SoundName } from './pattern';
import { isRecorded, RECORDED } from './recorded';
import { RECORDINGS } from '../view/feel/recorded';
import { loudness, RATE, render, toWav, VARIANTS } from './synth';

const fileOf = (name: SoundName, face = 0) => readFileSync(`assets/sounds/${name}${face ? `-${face + 1}` : ''}.wav`);
/** What the phone plays. */
function samplesOf(name: SoundName): Float32Array {
  if (!isRecorded(name)) return render(name);
  const file = fileOf(name);
  assert.deepEqual([file.readUInt16LE(22), file.readUInt32LE(24), file.readUInt16LE(34)], [1, RATE, 16], `${name}: one channel, ${RATE} Hz, 16 bits`);
  return Float32Array.from({ length: (file.length - 44) / 2 }, (_, i) => file.readInt16LE(44 + i * 2) / 32767);
}

for (const name of SOUNDS) {
  test(`sound ${name}: quiet, without clicks, the same in the app and in the browser`, () => {
    const samples = samplesOf(name);
    const seconds = samples.length / RATE;
    // Shorter files are cut off by some Android decoders.
    assert.ok(seconds >= 0.15 && seconds <= 1.5, `${seconds} s`);

    const peak = Math.max(...samples.map(Math.abs));
    assert.ok(peak > 0.05 && peak <= 0.35, `peak ${peak}`);
    assert.ok(Math.abs(samples[0] ?? 1) < 0.001, 'starts at zero');
    assert.ok(Math.abs(samples.at(-1) ?? 1) < 0.001, 'ends at zero');
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    assert.ok(Math.abs(mean) < 0.01, `leans to one side: ${mean}`);

    if (!isRecorded(name)) for (let face = 0; face < (VARIANTS[name] ?? 1); face++) assert.ok(fileOf(name, face).equals(toWav(render(name, face))), 'run: node assets/sounds/make.mjs');
  });
}

test('every recording is in the browser too and has a computed twin until it is read', () => {
  assert.deepEqual(Object.keys(RECORDINGS).sort(), [...RECORDED].sort());
  for (const name of RECORDED) {
    const mp3 = Buffer.from(RECORDINGS[name], 'base64');
    assert.ok(mp3.length > 800 && mp3.length < 12_000, `${name}: ${mp3.length} B`);
    assert.ok(render(name).length > 0);
  }
});

test('sounds are far enough apart to tell them without looking', () => {
  // Zero crossings say how high it is, energy over time says how it moves.
  const print = (name: (typeof SOUNDS)[number]) => {
    const samples = samplesOf(name);
    const step = RATE / 25;
    const total = samples.reduce((sum, v) => sum + v * v, 0);
    return Array.from({ length: 38 }, (_, i) => {
      const part = samples.slice(i * step, (i + 1) * step);
      const energy = part.reduce((sum, v) => sum + v * v, 0) / total;
      const crossings = part.reduce((sum, v, j) => sum + (j > 0 && v > 0 !== (part[j - 1] ?? 0) > 0 ? 1 : 0), 0);
      return [energy, energy * Math.log2(1 + crossings)] as const;
    }).flat();
  };
  const prints = SOUNDS.map((name) => [name, print(name)] as const);
  for (const [name, mine] of prints) {
    for (const [other, theirs] of prints) {
      if (name >= other) continue;
      const apart = Math.sqrt(mine.reduce((sum, v, i) => sum + (v - (theirs[i] ?? 0)) ** 2, 0));
      assert.ok(apart > 0.5, `${name} and ${other}: ${apart.toFixed(2)}`);
    }
  }
});

test('one family: nothing computed is louder than the recordings, except what bangs, and the faces of one sound are equally loud', () => {
  const recorded = Math.max(...RECORDED.map((name) => loudness(samplesOf(name))));
  for (const name of SOUNDS) {
    if (isRecorded(name)) continue;
    const faces = Array.from({ length: VARIANTS[name] ?? 1 }, (_, face) => loudness(render(name, face)));
    assert.ok(Math.max(...faces) <= (name === 'boom' ? 0.125 : recorded), `${name} ${faces}`);
    assert.ok(Math.max(...faces) / Math.min(...faces) < 1.02, `${name} ${faces}`);
  }
});
