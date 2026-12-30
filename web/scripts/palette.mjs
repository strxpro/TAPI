/**
 * Writes src/styles/palette.css from the colours of the app (src/view/theme/tokens.ts), so the site never has
 * a colour of its own. Runs before every build: npm run palette
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTION, groundOf, pairOf, PLACE_TONES, WORLD_TONES } from '../../src/view/theme/tokens.ts';

const pair = ([field, letters]) => `--f:${field};--i:${letters}`;
const rules = (look) => {
  const out = [];
  for (const world of ['guest', 'biz']) {
    const at = world === 'guest' ? ':root' : '[data-world=biz]';
    const [ground, ink] = groundOf(world, look);
    out.push(`${at}{--ground:${ground};--ink:${ink};${pair([ground, ink])};color-scheme:${look}}`);
    for (const tone of WORLD_TONES) out.push(`${world === 'guest' ? '' : `${at} `}[data-tone=${tone}]{${pair(pairOf(tone, look, world))}}`);
  }
  for (const tone of [...PLACE_TONES, 'biz']) out.push(`[data-tone=${tone}]{${pair(pairOf(tone, look))}}`);
  return out.join('\n');
};

/** The dot, the marked gap in a document, and the red of a mistake (readable on every block of the look). */
const extra = (look) => {
  const [mark, on] = pairOf('open', look);
  const [river, park] = ['sky', 'lime'].map((tone) => pairOf(tone, look)[look === 'dark' ? 1 : 0]);
  return `:root{--biz:${groundOf('biz', look)[0]};--action:${ACTION[0]};--on-action:${ACTION[1]};--river:${river};--park:${park};--mark:${mark};--on-mark:${on};--danger:${look === 'dark' ? '#FF9A80' : '#A81C06'}}`;
};

writeFileSync(
  join(import.meta.dirname, '../src/styles/palette.css'),
  `/* Written by scripts/palette.mjs from src/view/theme/tokens.ts. Do not edit. */\n${extra('light')}\n${rules('light')}\n[data-tone=action]{${pair(ACTION)}}\n@media (prefers-color-scheme:dark){\n${extra('dark')}\n${rules('dark')}\n}\n`,
);
