/**
 * Photographs the stand of the app (assets/stojak.glb, the scene of src/view/stand) from every side into
 * src/assets/stojak: the site turns it like a flip book, without a 3D engine in the browser.
 *   node scripts/stand.mjs        after a change of the model, the lights or the print
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ACCENTS } from '../../src/view/theme/tokens.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(import.meta.dirname, '../src/assets/stojak');
/** The QR code on the picture really scans: it opens the sample place in the public demo. */
const PAYLOAD = process.env.TAPI_DEMO_STAND ?? 'https://tapi-pokaz.vercel.app/#/s/ZRZYK222';
const LOGO = {
  d: 'M20 8V38c0 7 4 10 10 10M10 20H31M44 37a11 11 0 1022 0a11 11 0 10-22 0M66 27V48M88 37a11 11 0 1022 0a11 11 0 10-22 0M88 27V60M133 30V48M126.6 8.4a6.4 6.4 0 1012.8 0a6.4 6.4 0 10-12.8 0M133 16.5l0 1',
  box: [5, -3, 144, 68], stroke: 9,
};
const font = (file) => readFileSync(join(ROOT, 'src/view/theme/fonts', file)).toString('base64');
const FACES = [['Archivo', 'archivo'], ['Jakarta', 'jakarta']];
const SETS = [
  { name: 'las', color: 'black', accent: ACCENTS.las.hex, size: 960, yaws: [-0.42] },
  { name: 'jasny', color: 'white', accent: ACCENTS.las.hex, size: 960, yaws: [0.16] },
  { name: 'kobalt', color: 'white', accent: ACCENTS.kobalt.hex, size: 720, yaws: Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2) },
];

const { chromium } = createRequire(import.meta.url)('playwright');
const temporary = mkdtempSync(join(process.env.TAPI_TMP ?? tmpdir(), 'tapi-stojak-'));
const html = join(temporary, 'shot.html');
const build = spawnSync(process.execPath, [join(ROOT, 'tools/build-view.mjs'), '--entry=src/view/stand/dev/shot.tsx', `--out=${html}`], { cwd: ROOT });
if (build.status !== 0) throw new Error(String(build.stderr));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error));
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(async (faces) => {
    for (const [name, data] of faces) document.fonts.add(await new FontFace(name, `url(data:font/woff2;base64,${data})`, { weight: '200 800' }).load());
  }, FACES.map(([name, file]) => [name, font(`${file}-latin.woff2`)]));
  mkdirSync(OUT, { recursive: true });
  for (const { name, color, accent, size, yaws } of SETS) {
    const urls = await page.evaluate(async ({ color, accent, size, yaws, payload, logo }) => {
      const { createScene, drawLabel, HOME } = window.stand;
      const canvas = document.createElement('canvas');
      document.body.append(canvas);
      const never = () => undefined;
      const scene = createScene({ canvas, autoplay: false, reducedMotion: true, maxPixelRatio: 2, onLost: never, onTooSlow: never });
      scene.setPaused(true);
      Object.assign(scene.spin, HOME);
      scene.resize(size, size, 2);
      const fonts = { displayFont: "'Archivo'", textFont: 'Jakarta' };
      const label = await drawLabel({ venue: 'Zorzyk', payload, color, accent, caption: 'Zbieraj punkty', hint: 'Stuknij telefonem albo zeskanuj', logo, ...fonts });
      scene.setLabel(label, color, accent);
      const picture = document.createElement('canvas');
      picture.width = picture.height = size;
      const to = picture.getContext('2d');
      to.imageSmoothingQuality = 'high';
      const out = yaws.map((yaw) => {
        scene.spin.yaw = yaw;
        // Every resize draws again at once.
        scene.resize(size - 1, size - 1, 2);
        scene.resize(size, size, 2);
        to.clearRect(0, 0, size, size);
        to.drawImage(canvas, 0, 0, size, size);
        // The faint end of the shadow reaches the edge of the picture and would draw a square on the page.
        const pixels = to.getImageData(0, 0, size, size);
        for (let i = 3; i < pixels.data.length; i += 4) { const a = pixels.data[i]; if (a < 48) pixels.data[i] = Math.max(0, (a - 9) * (48 / 39)); }
        to.putImageData(pixels, 0, 0);
        return picture.toDataURL('image/webp', 0.86);
      });
      scene.dispose();
      canvas.remove();
      return out;
    }, { color, accent, size, yaws, payload: PAYLOAD, logo: LOGO });
    urls.forEach((url, i) => {
      const bytes = Buffer.from(url.split(',')[1], 'base64');
      const file = yaws.length > 1 ? `${name}-${String(i).padStart(2, '0')}.webp` : `${name}.webp`;
      writeFileSync(join(OUT, file), bytes);
      console.log(`${file}  ${Math.round(bytes.length / 1024)} kB`);
    });
  }
} finally {
  await browser.close();
  rmSync(temporary, { recursive: true, force: true });
}
