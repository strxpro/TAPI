/** Every real place of every town, under a finger: what the card promises has to happen, and what it says has to be what we wrote down. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { check, expect, go, top } from './journeys/lib.mjs';

const HERE = new URL('../../src/view/assets/lokale/', import.meta.url);
const TOWNS = readdirSync(HERE).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
const FOTO = 'https://tapi-pokaz.vercel.app/foto/';
const net = (url) => {
  const file = url.startsWith(FOTO) && new URL(`../../assets/foto/${url.slice(FOTO.length)}`, import.meta.url);
  return file && existsSync(file) ? { body: readFileSync(file), contentType: 'image/avif' } : undefined;
};
const call = (h, method, args) => h.page.evaluate(([m, a]) => globalThis.__shell.data.call(m, a), [method, args]);
const back = async (h) => {
  await h.page.evaluate(() => globalThis.__shell.router.back());
  await h.wait(350);
};
/** The last address the phone was asked to open. */
const opened = (h) => h.calls('open.url').at(-1)?.params?.url ?? '';
const middle = async (h, what) => {
  await what.evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.wait(120);
  await h.tap(what);
};
const plain = (text) => text.replace(/[\u00a0\u202f\u2060]/g, ' ');

for (const slug of TOWNS) {
  const places = JSON.parse(readFileSync(new URL(`${slug}.json`, HERE), 'utf8'));
  const locale = places[0].town.startsWith('it') ? 'it' : 'pl';
  check(`${slug}: każdy lokal ma zdjęcie, galerię, menu, telefon, stronę, trasę, zapis, zaproszenie i Google`, { world: 'guest', locale, reducedMotion: 'reduce', network: net, date: '2027-01-13', time: '12:30' }, async (h) => {
    for (const place of places) {
      const { id } = await call(h, 'venues.get', { slug: place.key });
      await go(h, 'guest.venue', { venueId: id });
      const card = top(h);
      const say = (what) => `${place.name}: ${what}`;
      await expect(card.locator('h1').first(), say('nazwa')).toContainText(place.name.split(' ')[0]);
      await expect(card.locator('img').first(), say('zdjęcie')).toBeVisible();
      for (const never of [/★/, /\d pkt/, /Zarezerwuj/]) await expect(card, say('nic zmyślonego')).not.toContainText(never);
      // The street alone is the headline: the postcode and the province are for the envelope.
      await expect(card.locator('[data-part=address] h2'), say('adres')).toHaveText(place.address.split(/,? \d{2}-?\d{3} /)[0]);
      const icon = (name) => card.locator('.l-icons button').filter({ hasText: name });
      if (place.phone) {
        await h.tap(icon(/Zadzwoń|Chiama/));
        await expect.poll(() => opened(h).replace(/[^\d+]/g, ''), say('telefon')).toBe(place.phone.replace(/[^\d+]/g, ''));
      } else await expect(icon(/Zadzwoń|Chiama/), say('bez telefonu')).toHaveCount(0);
      await h.tap(icon(/Więcej|Altro/));
      await h.wait(450);
      const site = h.page.getByRole('dialog').last().getByRole('button', { name: /^(Strona|Sito)$/ });
      if (place.website) {
        await h.tap(site);
        await expect.poll(() => opened(h).replace(/\/$/, ''), say('strona')).toBe(place.website.replace(/\/$/, ''));
      } else {
        await expect(site, say('bez strony')).toHaveCount(0);
        await back(h);
      }
      await h.wait(450);
      await h.tap(icon(/Zapisz|Salva/));
      await expect.poll(async () => (await call(h, 'venues.get', { slug: place.key })).saved, say('zapis')).toBe(true);
      await expect(card.locator('.l-cta'), say('guzik na dole')).toContainText(/Pokaż na mapie|Mostra sulla mappa/);
      await h.tap(icon(/Trasa|Percorso/));
      await expect(h.page.getByRole('dialog').last(), say('trasa')).toContainText(place.name);
      await h.wait(250);
      await back(h);
      await middle(h, card.locator('[data-part=crew] button').last());
      await expect(h.page.getByRole('dialog').last(), say('zaproszenie')).toContainText(place.name.split(' ')[0]);
      await h.wait(250);
      await back(h);
      // The photographs of the place, then up to twelve of its dishes that are not among them already.
      const shots = new Set(place.photos.map((one) => one.id));
      const dishes = new Set(place.menu.flatMap(({ items }) => items.flatMap((one) => (one.photo && !shots.has(one.photo) ? one.photo : []))));
      const count = shots.size + Math.min(dishes.size, 12);
      if (count > 1) await expect(card.locator('[data-part=photos] h2'), say('galeria')).toHaveText(new RegExp(`\\D${count}$`));
      const [section] = place.menu;
      if (section) {
        const part = card.locator('[data-part=menu]');
        await expect(part.locator('h2').first(), say('menu')).toHaveText({ pl: { culture: 'Bilety', shop: 'W sklepie' }, it: { culture: 'Biglietti', shop: 'In negozio' } }[locale][place.kind] ?? 'Menu');
        await go(h, 'guest.menu', { venueId: id });
        const words = plain(await top(h).innerText());
        for (const { items } of place.menu) for (const { name, price } of items) {
          expect(words, say(name.pl)).toContain(plain(name[locale]));
          if (price !== null && Number.isInteger(price)) expect(words, say(`${name.pl} ${price}`)).toMatch(new RegExp(`(^|\\s)${price} ${locale === 'it' ? '€' : 'zł'}`, 'm'));
        }
        await back(h);
      }
      await middle(h, card.locator('[data-part=google] button'));
      await expect.poll(() => opened(h), say('Google')).toMatch(/^https:\/\/(www|maps)\.google\./);
      await back(h);
    }
  });

  check(`${slug}: szukanie znajduje lokal i jego danie`, { world: 'guest', locale, reducedMotion: 'reduce', network: net, storage: {} }, async (h) => {
    const place = places.find(({ menu, alcohol }) => menu.length && !alcohol);
    await h.tap(h.page.locator('.od-town').first());
    const name = (await call(h, 'venues.get', { slug: place.key })).town?.name[locale] ?? (locale === 'it' ? 'Cracovia' : 'Kraków');
    await expect(h.page.locator('.od-ours button').first()).toBeVisible();
    await h.wait(500);
    const tile = h.page.locator('.od-ours button').filter({ hasText: name });
    // The town we stand in is not offered again.
    if (await tile.count()) await h.tap(tile.first());
    else await h.page.keyboard.press('Escape');
    await expect(h.page.locator('.od-town b').first()).toHaveText(name);
    await h.wait(600);
    const dish = place.menu[0].items[0].name[locale];
    for (const typed of [place.name, dish]) {
      await h.tap(h.page.getByRole('button', { name: /^(Szukaj|Cerca)$/ }).last());
      await h.page.getByRole('searchbox').last().fill(typed);
      await expect(h.page.getByRole('dialog').last(), typed).toContainText(place.name);
      await h.page.keyboard.press('Escape');
      await h.wait(500);
    }
  });
}
