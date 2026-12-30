import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SOUNDS } from './pattern';
import { RATE, render, toWav } from './synth';

for (const name of SOUNDS) {
  test(`sound ${name}: quiet, without clicks, the same in the app and in the browser`, () => {
    const samples = render(name);
    const seconds = samples.length / RATE;
    // Shorter files are cut off by some Android decoders.
    assert.ok(seconds >= 0.15 && seconds <= 1.5, `${seconds} s`);

    const peak = Math.max(...samples.map(Math.abs));
    assert.ok(peak > 0.05 && peak <= 0.35, `peak ${peak}`);
    assert.ok(Math.abs(samples[0] ?? 1) < 0.001, 'starts at zero');
    assert.ok(Math.abs(samples.at(-1) ?? 1) < 0.001, 'ends at zero');
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    assert.ok(Math.abs(mean) < 0.01, `leans to one side: ${mean}`);

    const file = readFileSync(`assets/sounds/${name}.wav`);
    assert.ok(file.equals(toWav(samples)), 'run: node assets/sounds/make.mjs');
  });
}

test('sounds are far enough apart to tell them without looking', () => {
  // Zero crossings say how high it is, energy over time says how it moves.
  const print = (name: (typeof SOUNDS)[number]) => {
    const samples = render(name);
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
