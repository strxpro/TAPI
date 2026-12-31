import assert from 'node:assert/strict';
import test from 'node:test';
import type { VenueKind } from '../api/contract';
import { ACCENT_HUE, contrast, groundOf, hueFor, KIND_HUE, pairOf, paletteCss, rememberHue, toneFor, tones, WORLD_HUE, WORLD_TONES, type Tones } from './tokens';

const LOOKS = ['light', 'dark'] as const;
/** Which letters may stand on which field. */
const ON: readonly (readonly [letters: keyof Tones, fields: readonly (keyof Tones)[]])[] = [
  ['ink', ['surf', 'mist', 'pale', 'glow']],
  ['sub', ['surf', 'mist', 'pale', 'glow']],
  ['deep', ['surf', 'mist', 'pale']],
  ['onfull', ['full']],
];

test('every letter can be read on every field, for each fifth degree, by day and by night', () => {
  let worst = 99;
  for (const look of LOOKS) {
    for (let hue = 0; hue < 360; hue += 5) {
      for (const cobalt of [false, true]) {
        const t = tones(hue, look, cobalt);
        for (const [letters, fields] of ON) {
          for (const field of fields) {
            const c = contrast([t[letters], t[field]]);
            worst = Math.min(worst, c);
            assert.ok(c >= 4.5, `${letters} on ${field}, hue ${hue}, ${look}: ${c.toFixed(2)}`);
          }
        }
      }
    }
  }
  assert.ok(worst < 12, 'the measure measures something');
});

/** Red, green and blue of a hex colour. */
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
test('nothing dark is green or brown: the night is plum, and so is the ink', () => {
  const dark = [tones(0).ink, tones(0).sub, ...Array.from({ length: 72 }, (_, i) => tones(i * 5, 'dark')).flatMap((t) => [t.mist, t.pale, t.glow, t.surf])];
  for (const hex of dark) {
    const [r, g, b] = rgb(hex);
    assert.ok(g < b && g <= Math.max(r, b) - 8, `${hex} has more green than blue`);
  }
});

test('the strong paint stays strong and changes softly from hue to hue', () => {
  for (let hue = 0; hue < 360; hue++) {
    const now = rgb(tones(hue).full);
    const next = rgb(tones(hue + 1).full);
    assert.ok(Math.max(...now) - Math.min(...now) > 80, `${hue} is grey`);
    now.forEach((v, i) => assert.ok(Math.abs(v - next[i]!) < 26, `a jump at ${hue}`));
  }
});

test('worlds and tones by name can be read', () => {
  for (const look of LOOKS) {
    for (const world of ['guest', 'biz', 'admin'] as const) {
      assert.ok(contrast(groundOf(world, look)) >= 7);
      for (const tone of [...WORLD_TONES, 'action', 'biz', 'admin'] as const) assert.ok(contrast(pairOf(tone, look, world)) >= 4.5, `${world} ${tone} ${look}`);
    }
    for (const tone of ['pink', 'amber', 'indigo', 'forest', 'lemon', 'wine', 'teal', 'sky', 'lime', 'h5'] as const) assert.ok(contrast(pairOf(tone, look)) >= 4.5, tone);
  }
});

test('the hue of a place: its own, then of its kind, then a steady one from its id', () => {
  assert.equal(hueFor({ id: 'a', kind: 'cafe', hue: 210.4 }), 210);
  assert.equal(hueFor({ id: 'a', kind: 'cafe', hue: null }), KIND_HUE.cafe);
  assert.equal(hueFor({ id: 'a', hue: 165 }), KIND_HUE.other, 'a green wall makes a lagoon');
  assert.equal(hueFor({ id: 'a', hue: 140 }), KIND_HUE.culture, '… or a lime, never a forest');
  for (let hue = 126; hue < 203; hue++) assert.ok([KIND_HUE.culture, KIND_HUE.other].includes(hueFor(hue)), `${hue} is mint or forest`);
  assert.equal(hueFor('cafe'), KIND_HUE.cafe);
  assert.equal(hueFor('biz'), WORLD_HUE.biz);
  assert.equal(hueFor(-10), 350);
  assert.equal(toneFor('nobody'), toneFor({ id: 'nobody' }));
  rememberHue({ id: 'v1', kind: 'shop' });
  assert.equal(toneFor('v1'), `h${KIND_HUE.shop}`);
  const count = new Map<string, number>();
  for (let i = 0; i < 1200; i++) count.set(toneFor(`v${i}x`), (count.get(toneFor(`v${i}x`)) ?? 0) + 1);
  assert.equal(count.size, 12);
  for (const [tone, n] of count) assert.ok(n > 60 && n < 145, `${tone}: ${n}`);
});

test('kinds of places can be told apart', () => {
  const kinds = (Object.keys(KIND_HUE) as VenueKind[]).filter((kind) => kind !== 'club');
  for (const a of kinds) for (const b of kinds) if (a < b) assert.ok(Math.abs(((KIND_HUE[a] - KIND_HUE[b] + 540) % 360) - 180) >= 29, `${a} and ${b}`);
});

test('the palette names everything older screens use', () => {
  const css = paletteCss();
  for (const name of ['paper', 'surf', 'ink', 'sub', 'hair', 'acc', 'acct', 'accl', 'soft', 'onacc', 'ground', 'f', 'i', 'mist', 'pale', 'glow', 'full', 'deep', 'onfull']) assert.match(css, new RegExp(`--${name}:`));
  for (const accent of Object.keys(ACCENT_HUE).slice(1)) assert.match(css, new RegExp(`data-accent=${accent}`));
});
