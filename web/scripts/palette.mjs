/**
 * Writes src/styles/palette.css from the colours of the app (src/view/theme), so the site never has a colour of its
 * own. Runs before every build: npm run palette
 */
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';

// The app is bundled, so its files name each other without an ending; Node wants the whole name.
registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context) });
const { mix, pairOf, tones, WORLD_HUE } = await import('../../src/view/theme/tokens.ts');

/** The names of the site for one world in one look. */
const names = (world, look) => {
  const t = tones(WORLD_HUE[world], look);
  return Object.entries({
    paper: t.mist, ink: t.ink, sub: t.sub, surf: t.surf, hair: t.hair, acc: t.full, acct: t.deep, accl: t.full, soft: t.pale, onacc: t.onfull, ground: t.mist, f: t.mist, i: t.ink,
  }).map(([name, value]) => `--${name}:${value};`).join('') + `color-scheme:${look}`;
};
const OF_WORLD = ['block', 'active', 'card', 'number', 'yes', 'no', 'open', 'nav', 'action'];
const NAMED = ['pink', 'amber', 'indigo', 'forest', 'lemon', 'wine', 'teal', 'sky', 'lime', 'biz'];
const field = (tone, look, world) => {
  const [f, i] = pairOf(tone, look, world);
  return `[data-tone=${tone}]{--f:${f};--i:${i};}`;
};
/** The guest is the page itself, the business inside it says so. */
const of = (look) => [
  `:root{${names('guest', look)}}`,
  ...OF_WORLD.map((tone) => field(tone, look, 'guest')),
  `[data-world=biz]{${names('biz', look)}}`,
  ...OF_WORLD.map((tone) => `[data-world=biz] ${field(tone, look, 'biz')}`),
  ...NAMED.map((tone) => field(tone, look, 'guest')),
].join('\n');

/** What the app has no name for: the marked gap in a document and the red of a mistake. */
const extra = (look) => {
  const [mark, on] = pairOf('lemon', look);
  return `:root{--mark:${mark};--on-mark:${on};--danger:${look === 'dark' ? '#FF9A80' : '#A81C06'}}`;
};

/** The scanner is dark by day as well: the names of the night on any block. */
const night = `[data-night]{${names('guest', 'dark')}}`;
/** … and a phone that lies in it lights up in the colours of the page again. */
const day = (look) => `[data-day]{${names('guest', look)}}`;
/** Shadows are the ink, thinned: --shade is its three numbers. */
const shade = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(' ');
const shades = `:root{--shade:${shade(tones(WORLD_HUE.guest).ink)}}`;
const deep = (world) => mix(tones(WORLD_HUE[world]).full, '#000000', 0.1);

writeFileSync(
  join(import.meta.dirname, '../src/styles/palette.css'),
  `/* Written by scripts/palette.mjs from src/view/theme/tokens.ts. Do not edit. */\n${shades}\n:root{--press-field:${deep('guest')}}\n[data-world=biz]{--press-field:${deep('biz')}}\n${extra('light')}\n${of('light')}\n${night}\n${day('light')}\n@media (prefers-color-scheme:dark){\n:root{--shade:0 0 0}\n${extra('dark')}\n${of('dark')}\n${day('dark')}\n}\n`,
);
