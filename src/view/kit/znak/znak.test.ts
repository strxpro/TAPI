import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAMPLE_LOGOS, sampleLogo } from './samples';
import { letterOf, letterSign, loadSigns, sampleSign } from './znak';

test('every sample logo has a drawing with all of its paints', async () => {
  assert.equal(sampleSign(sampleLogo('mlask')), undefined, 'not fetched before it is needed');
  await loadSigns();
  assert.ok(SAMPLE_LOGOS.length >= 24);
  for (const key of SAMPLE_LOGOS) {
    const sign = sampleSign(sampleLogo(key));
    assert.ok(sign, key);
    assert.equal(sign.plate.toLowerCase(), sampleLogo(key)!.color, key);
    for (const [, paint] of sign.inside.matchAll(/var\((--znak-[a-z])\)/g)) assert.match(sign.paints[paint as '--znak-p'], /^var\(--l, #[0-9A-Fa-f]{6}\) var\(--d, #[0-9A-Fa-f]{6}\)$/, key);
    assert.doesNotMatch(sign.inside, /undefined|https?:|<script|url\(/, key);
  }
});

test('a picture from the data is not a drawing, and a drawing nobody made falls back to the letter', () => {
  assert.equal(sampleSign(null), null);
  assert.equal(sampleSign({ ...sampleLogo('mlask')!, ref: 'venue-media/v-1/logo.webp' }), null);
  assert.equal(sampleSign({ ...sampleLogo('mlask')!, ref: 'sample/logo-constructor' }), null);
});

test('the letter is the first one of the name, whatever stands before it', () => {
  for (const [name, letter] of [['Mlask', 'M'], ['„Żarko”', 'Ż'], ['5 Smaków', '5'], ['è buono', 'È'], ['<b>', 'B'], ['...', '?']] as const) assert.equal(letterOf(name), letter);
  const one = letterSign({ id: 'v-1', name: '<img onerror=x>', kind: 'cafe' });
  assert.ok(one.inside.endsWith('>I</text>') && !one.inside.includes('<img'));
});

test('the same place has the same colours, its own hue wins over its kind', () => {
  assert.equal(letterSign({ name: 'A', kind: 'cafe' }).plate, letterSign({ name: 'B', kind: 'cafe' }).plate);
  assert.notEqual(letterSign({ name: 'A', kind: 'cafe', hue: 236 }).plate, letterSign({ name: 'A', kind: 'cafe' }).plate);
});
