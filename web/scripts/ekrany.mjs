/**
 * Takes the pictures of the app that stand on the site, from the app as it is today: src/assets/ekrany/<language>/<name>.webp
 *   node tools/build-view.mjs && node web/scripts/ekrany.mjs [pl en it] [--only=mapa,profil]
 * Run it after every visible change of a screen. Only sample places are in the pictures: a real one would look like our partner.
 * Needs Playwright, and the network for the tiles of the map (they come through curl, which knows the proxy of the machine).
 */
import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { closeBrowser, open } from '../../tests/e2e/harness.mjs';
import { become } from '../../tests/e2e/ja/konto.mjs';

const sharp = createRequire(import.meta.url)('sharp');
const OUT = resolve(import.meta.dirname, '../src/assets/ekrany');
/** A Wednesday, 14:00 in Kraków: places are open and a friend is out in town. */
const NOW = '2027-01-13T13:00:00.000Z';
/** Twice the widest phone on the site. */
const WIDTH = 720;
const args = process.argv.slice(2);
const only = args.find((arg) => arg.startsWith('--only='))?.slice(7).split(',');
const locales = ['pl', 'en', 'it'].filter((one) => args.includes(one));

const TILES = 'https://tiles.openfreemap.org/';
const tiles = new Map();
async function network(url) {
  if (!url.startsWith(TILES)) return undefined;
  if (!tiles.has(url)) tiles.set(url, promisify(execFile)('curl', ['-sSf', '--compressed', '-m', '20', url], { encoding: 'buffer', maxBuffer: 2 ** 25 }).then(({ stdout }) => stdout, () => null));
  const body = await tiles.get(url);
  return body ? { status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: /\/\d+\/\d+\/\d+/.test(url) ? 'application/x-protobuf' : 'application/json', body } : undefined;
}

/** Each walk starts a fresh phone and takes the pictures on its way. */
const WALKS = {
  async miasto({ h, shot, nav, link, name }) {
    // The first screen begins with real places; the sample ones follow after them.
    for (let i = 0; i < 24 && !(await name()).includes('Siorb'); i++) {
      await h.drag({ x: 300, y: 360 }, [-200, 0], { ms: 150 });
      await h.wait(500);
    }
    if (!(await name()).includes('Siorb')) throw new Error('„Siorb” nie stanął na pierwszym ekranie');
    await h.wait(1200);
    await shot('odkrywaj');
    await link('tapi://v/siorb');
    await shot('lokal');
    await h.emit('back', {});
    await h.wait(800);
    await nav(1, 6000);
    await shot('mapa');
  },
  async ola({ h, shot, nav, link, rest }) {
    await become(h, 0);
    await rest();
    await shot('profil');
    await nav(3);
    await shot('znajomi');
    await h.tap(h.page.getByText(/^(Rozmowy|Chats|Chat)$/).last());
    await h.wait(1200);
    const rows = h.page.locator('.layer:not([data-away])').last();
    await h.tap(rows.getByText(/Piątek, w końcu|Friday, finally|Finalmente venerdì/).last());
    await h.wait(1800);
    await h.tap(h.page.getByText(/^(Dokąd|Where|Dove)$/).last());
    await h.wait(1500);
    await shot('grupa');
    await h.emit('back', {});
    await h.wait(1200);
    await h.tap(rows.getByText(/Kapsuły czasu|Time capsules|Capsule del tempo/).last());
    await h.wait(1500);
    await h.tap(h.page.getByText(/^(Otwórz|Open it|Open|Apri)$/).last());
    await h.wait(2200);
    await shot('kapsula');
    await link('tapi://s/MASKM222', 9000);
    await shot('skanuj');
    await nav(4);
    await h.tap(h.page.locator('.ty button').filter({ hasText: /(Zapisane|Saved|Salvati)/ }).first());
    await h.wait(1500);
    await h.tap(h.page.getByText('Sobota bez pośpiechu').last());
    await h.wait(3500);
    await shot('plan');
  },
  async firma({ h, shot, nav }) {
    await h.tap('.demo-mark');
    await h.wait(800);
    await h.tap(h.page.getByRole('dialog').last().getByRole('button').nth(1));
    await h.wait(3500);
    for (const [i, name] of ['pulpit', 'rezerwacje', 'odbierz', 'oferty', 'wizytowka'].entries()) {
      if (i) await nav(i);
      await shot(name);
    }
  },
};

for (const locale of locales.length ? locales : ['pl', 'en', 'it']) {
  const folder = join(OUT, locale);
  mkdirSync(folder, { recursive: true });
  for (const [walk, go] of Object.entries(WALKS)) {
    const h = await open({ locale, scale: 2, now: NOW, boot: { start: 'recovered' }, network });
    const name = () => h.page.evaluate(() => [...document.querySelectorAll('.od .od-name')].find((e) => { const { left, width } = e.getBoundingClientRect(); return width > 20 && left > -5 && left < 60; })?.textContent ?? '');
    const rest = () => h.wait(1500);
    const nav = async (i, ms = 1800) => { await h.tap(h.page.locator('nav').getByRole('button').nth(i)); await h.wait(ms); };
    const link = async (url, ms = 2500) => { await h.emit('opened', { from: 'link', url }); await h.wait(ms); };
    const shot = async (file) => {
      if (only && !only.includes(file)) return;
      const { size } = await sharp(await h.page.screenshot()).resize(WIDTH).webp({ quality: 78, effort: 6, smartSubsample: true }).toFile(join(folder, `${file}.webp`));
      console.log(`${locale}/${file}.webp  ${Math.round(size / 1000)} kB`);
    };
    try {
      await h.page.waitForSelector('.demo-mark');
      await rest();
      await go({ h, shot, nav, link, name, rest });
      if (h.errors.length) console.log(walk, h.errors.slice(0, 3));
    } catch (error) {
      console.log(`${locale}, ${walk}: ${String(error.message).split('\n')[0]}`);
      await h.page.screenshot({ path: join(tmpdir(), `ekrany-${locale}-${walk}.png`) });
    } finally {
      await h.close();
    }
  }
}
await closeBrowser();
