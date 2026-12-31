/**
 * Draws the icons and the splash from the mark "Wycięte okno": a "t" with the pin standing on its bar.
 *
 *   node tools/marka/znak.mjs
 *
 * writes assets/{icon,icon-dark,icon-tinted,android-icon-*,splash-icon,favicon}.png and the icons of the web site.
 * The drawings lie in ./svg; the same mark is `src/view/shell/word.ts`. Needs Playwright. The results are committed:
 * run it only when the mark changes.
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SUN = '#FFDA2A';
const INK = '#1C1626';

const drawing = async (name) => (await readFile(join(HERE, 'svg', `${name}.svg`), 'utf8')).replace(/ (width|height)="[\d.]+"/g, '');
const ios = await drawing('ikona-ios');
/** iOS paints the tinted icon in one colour of its own: it wants light on black. */
const tinted = (await drawing('ikona-ios-ciemna')).replaceAll(INK, '#000').replace(SUN, '#fff');
/** A tab of a browser is 16 to 32 px: the thinner mark, in the colours of the icon. */
const small = (await drawing('znak-maly')).replace(INK, SUN).replaceAll(/fill="(?!#FFDA2A" d="M54 )[^"]+"/g, `fill="${INK}"`);

/** [file, size, drawing, transparent]. The splash is the bare colour: the first letter is written by the view itself. */
const FILES = [
  ['assets/icon.png', 1024, ios, false],
  ['assets/icon-dark.png', 1024, await drawing('ikona-ios-ciemna'), false],
  ['assets/icon-tinted.png', 1024, tinted, false],
  ['assets/android-icon-foreground.png', 512, await drawing('ikona-android-przod'), true],
  ['assets/android-icon-background.png', 512, await drawing('ikona-android-tlo'), false],
  ['assets/android-icon-monochrome.png', 432, await drawing('ikona-android-jeden-kolor'), true],
  ['assets/splash-icon.png', 384, '<svg viewBox="0 0 1 1"></svg>', true],
  ['assets/favicon.png', 48, small, true],
  ['web/src/app/icon.png', 96, small, true],
  ['web/src/app/apple-icon.png', 180, ios, false],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, svg, transparent] of FILES) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0;background:transparent}body>svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: join(ROOT, name), omitBackground: transparent });
}
await browser.close();
