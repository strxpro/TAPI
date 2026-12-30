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
