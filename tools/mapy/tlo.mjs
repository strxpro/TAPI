/**
 * The towns as pictures that lie behind the carousel of „Odkrywaj”: soft, seen from a side, one for the day and one for the night.
 * A phone only moves a small ready picture; before this it painted the town on two canvases as large as the screen and blurred them.
 *
 *   node tools/mapy/tlo.mjs        after tools/mapy/wytnij.py or a change of the colours of the map
 *
 * Painted by the map's own code (src/view/map/mini.ts), so the picture and „W pobliżu” always show the same town. Writes
 * src/view/assets/mapy/tlo: two .webp for every town and index.ts with their places.
 */
import { globSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MAPS = join(ROOT, 'src/view/assets/mapy');
const OUT = join(MAPS, 'tlo');
/** The zoom it is painted for and is shown at. Pixels of the picture for one of the screen there. How strong the colours may be squeezed. */
const LOOK = { zoom: 15, ratio: 0.3, quality: 0.12 };
/** Around the town, in tiles of zoom 14: there is water, greens and main roads. */
const AIR = 0.22;

const towns = globSync('*.ts', { cwd: MAPS }).map((file) => basename(file, '.ts')).sort();
const entry = `
  import { cityOf } from './src/view/map/cities';
  import { GUEST_DARK, GUEST_LIGHT } from './src/view/map/colors';
  import { toLatLng } from './src/view/map/geo';
  import { drawMini, openMini, unitsOf } from './src/view/map/mini';
  import { pitchAt } from './src/view/map/tilt';
  ${towns.map((town, i) => `import { DATA as d${i} } from './src/view/assets/mapy/${town}';`).join('\n')}
  const ALL = { ${towns.map((town, i) => `'${town}': d${i}`).join(', ')} };
  const TWICE = 4;
  window.paint = ({ town, night, zoom, ratio, quality, air }) => {
    const data = ALL[town];
    const mini = openMini(data, cityOf({ id: town, lat: 0, lng: 0 }).center);
    const units = unitsOf(data);
    const tile = 512 * 2 ** (zoom - 14);
    const [wide, high] = [data.size[0] / units + 2 * air, data.size[1] / units + 2 * air];
    const pitch = pitchAt(zoom);
    const flat = Math.cos((pitch * Math.PI) / 180);
    const big = document.createElement('canvas');
    drawMini(big, mini, {
      center: toLatLng({ x: data.at[0] - air + wide / 2, y: data.at[1] - air + high / 2 }), zoom, width: wide * tile, height: high * tile,
      colors: night ? GUEST_DARK : GUEST_LIGHT, ratio: ratio * TWICE, eye: { pitch, bearing: 0, far: 0 },
    });
    const small = document.createElement('canvas');
    small.width = Math.round(wide * tile * ratio);
    small.height = Math.round(high * tile * ratio * flat);
    const pen = small.getContext('2d', { alpha: false });
    pen.imageSmoothingQuality = 'high';
    // The softness is in the picture: nothing has to be blurred on the phone.
    pen.filter = 'blur(' + (1.5 * ratio).toFixed(2) + 'px)';
    pen.drawImage(big, 0, 0, small.width, small.height);
    big.width = big.height = 0;
    return { at: [data.at[0] - air, data.at[1] - air], size: [small.width, small.height], tile: [small.width / wide, small.height / high], url: small.toDataURL('image/webp', quality) };
  };`;

const { outputFiles } = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'chrome120', logLevel: 'error' });
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><body></body>');
  await page.addScriptTag({ content: outputFiles[0].text });
  await mkdir(OUT, { recursive: true });
  const rows = [];
  for (const town of towns) {
    let row;
    for (const [night, name] of [[false, 'dzien'], [true, 'noc']]) {
      const { url, ...place } = await page.evaluate((what) => window.paint(what), { town, night, air: AIR, ...LOOK });
      const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
      await writeFile(join(OUT, `${town}-${name}.webp`), bytes);
      console.log(`${town} ${name}: ${place.size.join('×')}, ${(bytes.length / 1024).toFixed(1)} kB`);
      row = place;
    }
    const short = (list) => `[${list.map((n) => +n.toFixed(5)).join(', ')}]`;
    rows.push(`  '${town}': { at: ${short(row.at)}, tile: ${short(row.tile)}, size: ${short(row.size)}, light: () => import('./${town}-dzien.webp'), dark: () => import('./${town}-noc.webp') },`);
  }
  await writeFile(join(OUT, 'index.ts'), `/** Made by tools/mapy/tlo.mjs. © OpenStreetMap contributors, ODbL. */
export interface Tlo {
  /** The north-west corner, in tiles of zoom 14. */
  at: readonly [x: number, y: number];
  /** Pixels of the picture in one tile of zoom 14, across and down. It is seen from a side, so fewer go down. */
  tile: readonly [x: number, y: number];
  /** Pixels. */
  size: readonly [width: number, height: number];
  light: () => Promise<{ default: string }>;
  dark: () => Promise<{ default: string }>;
}
export const TLO: Readonly<Record<string, Tlo>> = {
${rows.join('\n')}
};
`);
} finally {
  await browser.close();
}
