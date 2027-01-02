/** Towns: the whole app follows the town somebody picks, its money, its clock and its language. And the sign of a venue. */
import { ask, check, expect, go, top } from './journeys/lib.mjs';

const GUEST = { world: 'guest' };
/** A town without a single place, also when real ones come to Skoczów. */
const SANDOMIERZ = { latitude: 50.682, longitude: 21.749 };
const town = (h) => h.page.locator('.od-town b');
const pick = async (h, typed, name) => {
  await h.tap(h.page.locator('.od-town'));
  await h.page.getByRole('searchbox').last().fill(typed);
  await h.tap(h.page.locator('.od-town-row').filter({ hasText: name }).first());
  await expect(town(h)).toHaveText(name);
  await h.wait(1500);
};

check('miejscowość: Bolonia wpisana bez ogonków, lokale, euro i włoski jednym dotknięciem, pamiętane po ponownym otwarciu', { ...GUEST }, async (h) => {
  await expect(town(h)).toHaveText('Kraków');
  await pick(h, 'BOLON', 'Bolonia');
  await expect(h.page.locator('.k-screen').last()).toContainText('A Bruciapelo');
  await expect(h.page.locator('#prizes')).toBeAttached();
  for (let i = 0; i < 12 && !(await h.page.locator('#plan').count()); i++) {
    await h.page.locator('.od-screen .k-view').first().evaluate((el) => el.scrollBy(0, 500));
    await h.wait(250);
  }
  await expect(h.page.locator('#plan')).toContainText('€');
  await expect(h.page.locator('#plan')).not.toContainText('zł');
  await go(h, 'guest.menu', { venueId: 'v-lume' });
  await expect(top(h)).toContainText('13 €');
  await h.page.evaluate(() => globalThis.__shell.router.back());
  await h.wait(700);
  await h.tap(h.page.locator('.od-town'));
  await h.tap(h.page.getByRole('button', { name: 'Mów do mnie po włosku' }));
  await expect(town(h)).toHaveText('Bologna');
  await expect(h.page.locator('.nav')).toContainText('Scopri');
  // The account knows the town, not where the phone is.
  const { value } = await ask(h, 'session.get');
  expect(value.me.town.id).toBe('it-bologna');
  await h.page.reload();
  await h.page.locator('.nav').waitFor();
  await expect(town(h)).toHaveText('Bologna');
  await expect(h.page.locator('.k-screen').last()).toContainText('A Bruciapelo');
});

check('miejscowość: telefon w Sandomierzu pokazuje Sandomierz, mówi wprost, że nikogo tu nie ma, i zapamiętuje prośbę', { ...GUEST, location: SANDOMIERZ }, async (h) => {
  await expect(town(h)).toHaveText('Sandomierz');
  const screen = h.page.locator('.k-screen').last();
  await expect(screen).toContainText('Sandomierz');
  const { value } = await ask(h, 'towns.get', { town: 'pl-sandomierz' });
  expect(value.venues).toBe(0);
  await expect(screen).toContainText('Kraków');
  await h.tap(h.page.getByRole('button', { name: 'Daj znać, gdy tu będziemy' }));
  await expect(screen).toContainText('Damy ci znać');
  expect((await ask(h, 'towns.get', { town: 'pl-sandomierz' })).value.wished).toBe(true);
});

check('miejscowość: literówka też znajduje, a lupa przenosi do innego miasta i nie wraca na wierzch', { ...GUEST }, async (h) => {
  await h.tap(h.page.locator('.od-town'));
  await h.page.getByRole('searchbox').last().fill('Pszcyna');
  await expect(h.page.locator('.od-say')).toHaveText('Takiej nie znam. Może chodzi o:');
  await h.tap(h.page.locator('.od-ours button, .od-town-row').first());
  await expect(town(h)).toHaveText('Pszczyna');
  await h.wait(1200);
  await h.page.evaluate(() => globalThis.__shell.sheets.open('search', { q: 'cieszyn' }));
  await h.tap(h.page.locator('[data-other=town-pl-cieszyn]'));
  await expect(town(h)).toHaveText('Cieszyn');
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await h.wait(900);
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
});

check('miejscowość: bez zgody na lokalizację zostaje nazwa do wpisania', { ...GUEST, width: 360, height: 640, theme: 'dark', reducedMotion: true }, async (h) => {
  await h.tap(h.page.locator('.od-town'));
  await h.tap(h.page.getByRole('button', { name: 'Użyj mojej lokalizacji' }));
  await expect(h.page.locator('.od-say')).toBeVisible();
  await expect(h.page.getByRole('searchbox').last()).toBeFocused();
  await h.page.getByRole('searchbox').last().fill('xqzw');
  await expect(h.page.locator('.od-towns')).toHaveCount(0);
});

check('logo lokalu: szeroki napis dostaje brzegi, przezroczysty zostaje przezroczysty, zdjęcie jest przycięte, a zdjęte logo znika', {}, async (h) => {
  const signs = await h.page.evaluate(async () => {
    const { engine } = globalThis.__shell.data;
    const draw = (w, height, paint) => new Promise((done) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height });
      paint(canvas.getContext('2d'), w, height);
      canvas.toBlob(done, 'image/png');
    });
    const word = (ink, ground) => (brush, w, height) => {
      if (ground) Object.assign(brush, { fillStyle: ground }).fillRect(0, 0, w, height);
      brush.fillStyle = ink;
      brush.fillRect(w * 0.1, height * 0.3, w * 0.8, height * 0.4);
    };
    const files = {
      wide: await draw(1200, 300, word('#ffffff', '#c8102e')), clear: await draw(900, 300, word('#101010')), small: await draw(64, 64, word('#ffffff', '#0a5c36')),
      photo: await draw(1600, 900, (brush, w, height) => { const g = brush.createLinearGradient(0, 0, w, height); g.addColorStop(0, '#ffcc00'); g.addColorStop(1, '#003366'); brush.fillStyle = g; brush.fillRect(0, 0, w, height); }),
    };
    const out = {};
    for (const [name, file] of Object.entries(files)) {
      const made = await engine.media.upload(file, 'logo');
      await engine.call('biz.logo.set', { venueId: 'v-zorzyk', logo: made });
      const { logo } = await engine.call('venues.get', { venueId: 'v-zorzyk' });
      const image = new Image();
      image.src = await engine.media.url(logo.ref);
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      const brush = canvas.getContext('2d');
      brush.drawImage(image, 0, 0);
      const at = (x, y) => [...brush.getImageData(Math.floor(x * (image.width - 1)), Math.floor(y * (image.height - 1)), 1, 1).data];
      out[name] = { width: logo.width, height: logo.height, color: logo.color, top: at(0.5, 0.05), middle: at(0.5, 0.5) };
    }
    return out;
  });
  const near = (pixel, other) => pixel.every((part, i) => Math.abs(part - other[i]) <= 12);
  expect([signs.wide.width, signs.wide.height, signs.clear.width, signs.small.width, signs.photo.width, signs.photo.height]).toEqual([512, 512, 512, 64, 512, 512]);
  expect(near(signs.wide.top, [200, 16, 46, 255]) && near(signs.wide.middle, [255, 255, 255, 255])).toBe(true);
  expect(signs.clear.top[3]).toBe(0);
  expect(near(signs.clear.middle, [16, 16, 16, 255])).toBe(true);
  const { value } = await ask(h, 'biz.logo.set', { venueId: 'v-zorzyk', logo: null });
  expect(value.logo).toBe(null);
});
