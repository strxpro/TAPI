/**
 * Draws the app's icons and the splash from the mark of the intro: four blocks, t-a-p-i, and the dot of the "i".
 *
 *   node tools/marka/znak.mjs      writes assets/{icon,android-icon-*,splash-icon,favicon}.png
 *
 * Needs Playwright. The results are committed; run it only when the mark changes.
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const font = (await readFile(join(ROOT, 'src/view/theme/fonts/anybody-latin.woff2'))).toString('base64');

const COLOURS = { t: ['#FF9CCB', '#4A0A22'], a: ['#FFB21A', '#3D1800'], p: ['#2C36F0', '#FFD9EC'], i: ['#E6E9ED', '#111214'] };
const DOT = '#FF4A1F';

/** `inset`: how much of the square stays empty on each side, `one`: a single colour with the letters cut out. */
function mark(size, { inset = 0, gap = 0.022, radius = 0.09, ground = 'transparent', one = false } = {}) {
  const room = size * (1 - 2 * inset);
  const cell = (room - room * gap) / 2;
  const at = (n) => size * inset + n * (cell + room * gap);
  const blocks = ['t', 'a', 'p', 'i'].map((letter, n) => {
    const [x, y] = [at(n % 2), at(Math.floor(n / 2))];
    const [field, ink] = one ? ['#fff', '#000'] : COLOURS[letter];
    const box = `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="${room * radius}" fill="${field}"/>`;
    const middle = x + cell / 2;
    if (letter === 'i') {
      return `${box}<rect x="${middle - cell * 0.13}" y="${y + cell * 0.45}" width="${cell * 0.26}" height="${cell * 0.4}" fill="${ink}"/>
        <circle cx="${middle}" cy="${y + cell * 0.26}" r="${cell * 0.145}" fill="${one ? '#000' : DOT}"/>`;
    }
    const base = { t: 0.82, a: 0.8, p: 0.7 }[letter];
    return `${box}<text x="${middle}" y="${y + cell * base}" font-size="${cell * 0.92}" text-anchor="middle" fill="${ink}">${letter}</text>`;
  });
  const drawing = one
    ? `<mask id="m">${blocks.join('')}</mask><rect width="${size}" height="${size}" fill="#fff" mask="url(#m)"/>`
    : `<rect width="${size}" height="${size}" fill="${ground}"/>${blocks.join('')}`;
  return `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">${drawing}</svg>`;
}

const dot = (size) => `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${DOT}"/></svg>`;
const plain = (size, colour) => `<svg width="${size}" height="${size}"><rect width="100%" height="100%" fill="${colour}"/></svg>`;

/** Android cuts the icon to a circle or a squircle: only the middle 61 % is always seen. */
const FILES = [
  ['icon.png', 1024, mark(1024, { inset: 0.07, ground: '#FFFFFF' }), false],
  ['android-icon-foreground.png', 512, mark(512, { inset: 0.275 }), true],
  ['android-icon-background.png', 512, plain(512, '#FFFFFF'), false],
  ['android-icon-monochrome.png', 432, mark(432, { inset: 0.275, one: true }), true],
  ['splash-icon.png', 384, dot(384), true],
  ['favicon.png', 48, mark(48, { inset: 0.02, radius: 0.12 }), true],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, svg, transparent] of FILES) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:50% 150%}
    body{margin:0;background:transparent}svg{display:block}text{font:850 1px A;font-stretch:78%}</style>${svg}`.replaceAll(/<text ([^>]*)font-size="([\d.]+)"/g, '<text $1style="font-size:$2px"'));
  await page.evaluate(() => document.fonts.load('850 20px A').then(() => document.fonts.ready));
  await page.screenshot({ path: join(ROOT, 'assets', name), omitBackground: transparent });
}
await browser.close();
