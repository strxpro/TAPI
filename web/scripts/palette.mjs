/**
 * Writes src/styles/palette.css from the colours of the app (src/view/theme/tokens.ts), so the site never has
 * a colour of its own. Runs before every build: npm run palette
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { mix, paletteCss, pairOf } from '../../src/view/theme/tokens.ts';

const rules = paletteCss().split('\n').filter((rule) => !/data-accent|data-world=admin|data-tone=admin/.test(rule));

/** The rules of one look with the names of the site: the guest is the page itself, a world inside it says so. */
const of = (look) => rules
  .filter((rule) => rule.includes(`[data-theme=${look}]`))
  .map((rule) => rule
    .replaceAll(`[data-world=guest][data-theme=${look}] `, '')
    .replaceAll(`[data-world=guest][data-theme=${look}]`, ':root')
    .replaceAll(`[data-world=biz][data-theme=${look}]`, '[data-world=biz]')
    .replaceAll(`[data-theme=${look}] `, ''))
  .join('\n');

/** What the app has no name for: the marked gap in a document and the red of a mistake. */
const extra = (look) => {
  const [mark, on] = pairOf('lemon', look);
  return `:root{--mark:${mark};--on-mark:${on};--danger:${look === 'dark' ? '#FF9A80' : '#A81C06'}}`;
};

/** The scanner is dark by day as well: the names of the night on any block. */
const night = rules.find((rule) => rule.startsWith('[data-world=guest][data-theme=dark]{')).replace('[data-world=guest][data-theme=dark]', '[data-night]');
/** … and a phone that lies in it lights up in the colours of the page again. */
const day = (look) => rules.find((rule) => rule.startsWith(`[data-world=guest][data-theme=${look}]{`)).replace(`[data-world=guest][data-theme=${look}]`, '[data-day]');
/** Shadows are the ink, thinned: --shade is its three numbers. */
const shade = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(' ');
const shades = `:root{--shade:${shade(pairOf('active', 'light')[0])}}`;
const deep = (world) => mix(pairOf('yes', 'light', world)[0], '#000000', 0.18);

writeFileSync(
  join(import.meta.dirname, '../src/styles/palette.css'),
  `/* Written by scripts/palette.mjs from src/view/theme/tokens.ts. Do not edit. */\n${shades}\n:root{--press-field:${deep('guest')}}\n[data-world=biz]{--press-field:${deep('biz')}}\n${extra('light')}\n${of('light')}\n${night}\n${day('light')}\n@media (prefers-color-scheme:dark){\n:root{--shade:0 0 0}\n${extra('dark')}\n${of('dark')}\n${day('dark')}\n}\n`,
);
