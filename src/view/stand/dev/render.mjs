/**
 * Renders the two bodies of the still image into ../media. Run it again after any change of the model,
 * the lights or the starting pose:   node src/view/stand/dev/render.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../..');
const MEDIA = join(HERE, '../media');
const SIZE = 720;

const { chromium } = createRequire(import.meta.url)('playwright');
const temporary = mkdtempSync(join(tmpdir(), 'tapi-stand-'));
const html = join(temporary, 'shot.html');
const build = spawnSync(process.execPath, [join(ROOT, 'tools/build-view.mjs'), '--entry=src/view/stand/dev/shot.tsx', `--out=${html}`], { cwd: ROOT });
if (build.status !== 0) throw new Error(String(build.stderr));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error));
  await page.goto(pathToFileURL(html).href);
  const result = await page.evaluate(async (size) => {
    const { createScene, HOME } = window.stand;
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    const never = () => undefined;
    const scene = createScene({ canvas, autoplay: false, reducedMotion: true, maxPixelRatio: 2, onLost: never, onTooSlow: never });
    scene.setPaused(true);
    Object.assign(scene.spin, HOME);
    scene.resize(size, size, 2);
    const shot = (color, paper) => {
      const label = document.createElement('canvas');
      label.width = label.height = 16;
      const pen = label.getContext('2d');
      pen.fillStyle = paper;
      pen.fillRect(0, 0, 16, 16);
      scene.setLabel(label, color, '#888');
      const picture = document.createElement('canvas');
      picture.width = picture.height = size;
      const to = picture.getContext('2d', { willReadFrequently: true });
      to.imageSmoothingQuality = 'high';
      to.drawImage(canvas, 0, 0, size, size);
      return { url: picture.toDataURL('image/webp', 0.9), pixel: (x, y) => to.getImageData(x * size, y * size, 1, 1).data[1] };
    };
    const corners = scene.corners();
    const middle = [0, 1].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / 4);
    const pictures = {};
    const gain = {};
    for (const color of ['black', 'white']) {
      const empty = shot(color, '#000');
      const full = shot(color, '#fff');
      pictures[color] = empty.url;
      gain[color] = Number(((full.pixel(...middle) - empty.pixel(...middle)) / 255).toFixed(3));
    }
    scene.dispose();
    return { pictures, pose: { size, corners: corners.map((c) => c.map((x) => Number(x.toFixed(5)))), gain } };
  }, SIZE);
  mkdirSync(MEDIA, { recursive: true });
  for (const [color, url] of Object.entries(result.pictures)) {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(join(MEDIA, `still-${color}.webp`), bytes);
    console.log(`still-${color}.webp  ${Math.round(bytes.length / 1024)} kB`);
  }
  writeFileSync(join(MEDIA, 'still.json'), `${JSON.stringify(result.pose)}\n`);
  console.log(result.pose);
} finally {
  await browser.close();
  rmSync(temporary, { recursive: true, force: true });
}
