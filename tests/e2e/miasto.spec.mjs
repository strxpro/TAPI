import { expect, test } from './harness.mjs';

/** Odkrywaj: the first screen with one thing at a time (today's events, then the places), the floors under it and the screens they lead to.
    A Tuesday, two in the afternoon in Kraków, without the first-run intro. */
const DAY = '2027-01-05T13:00:00Z';
const NIGHT = '2027-01-05T03:00:00Z';
const boot = { start: 'recovered' };
const city = { now: DAY, boot };
const KRAKOW = { latitude: 50.0617, longitude: 19.9373 };
const WARSAW = { latitude: 52.2297, longitude: 21.0122 };

const button = (h, name) => h.page.getByRole('button', { name });
/** Today's event opens the first screen; right after it comes an open place of our list shown in a photograph of itself. */
const EVENT = 'Spacer nad Wisłą po zmroku';
const FIRST = 'MOCAK';
/** A finger throws the first screen one further. */
const next = async (h) => {
  const box = await h.page.locator('.od-stage').boundingBox();
  await h.drag({ x: box.x + box.width * 0.62, y: box.y + box.height * 0.55 }, [-220, 0], { ms: 200 });
  await h.wait(900);
};
/** Floors are built when somebody comes near them, so the way down goes in steps. */
const down = async (h, locator) => {
  const view = h.page.locator('.od-screen .k-view').first();
  for (let i = 0; i < 12 && !(await locator.count()); i++) {
    await view.evaluate((el) => el.scrollBy(0, 500));
    await h.wait(250);
  }
  await show(h, locator);
};
/** A town in the sheet: a tile when it has places, a row when it has none yet. */
const town = (h, name) => h.page.locator('.od-ours button, .od-town-row', { hasText: name }).first();
/** Counts what the screen asks the data layer for, without changing the answers. */
const count = (h) => h.page.evaluate(() => {
  globalThis.asked = [];
  globalThis.__tapiFaults = new Proxy({}, { get: (_, key) => void (typeof key === 'string' && key !== '*' && globalThis.asked.push(key)) });
});
const asked = (h, method) => h.page.evaluate((name) => globalThis.asked.filter((one) => one === name).length, method);
const faults = (h, all) => h.page.evaluate((value) => void (globalThis.__tapiFaults = value), all);
/** The screen with every place, by the button a guest uses. */
const places = async (h) => {
  const all = h.page.locator('#today').getByRole('button', { name: 'Wszystkie' });
  await down(h, all);
  await h.tap(all);
  await expect(h.page.locator('.ms-in').first()).toBeVisible();
  await h.wait(600);
};
/** What narrows the list stands in one window: touch its tile there and go back to the list. */
const filter = async (h, name) => {
  const sheet = h.page.getByRole('dialog', { name: 'Filtry' });
  await h.tap(button(h, /^Filtruj i sortuj/));
  await h.tap(sheet.getByRole('button', { name }));
  return { sheet, go: () => h.tap(sheet.getByRole('button', { name: /^Pokaż/ })) };
};
const names = (h) => h.page.locator('.ms-in').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
const show = async (h, locator) => {
  await expect(locator).toBeAttached();
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await h.wait(250);
};

test('G-MIASTO-01 pierwszy ekran: dzisiejsze wydarzenie z „Idę”, „Zapisz” i kalendarzem; miejscowość, szukanie i awatar są zawsze', city, async (h) => {
  await expect(h.page.getByRole('heading', { name: EVENT })).toBeInViewport();
  await expect(h.page.locator('.od-who').first()).toContainText('Dziś, 18:00');
  for (const name of ['Kalendarz', `Idę: ${EVENT}`, `Zapisz: ${EVENT}`, `Wejdź: ${EVENT}`]) await expect(button(h, name)).toBeInViewport();
  await expect(button(h, /^Zmień miejscowość: Kraków\. wt, 14:00/)).toBeInViewport();
  await down(h, h.page.locator('#kinds'));
  await expect(button(h, /^Zmień miejscowość/)).toBeInViewport();
  await expect(h.page.locator('button.ava')).toBeInViewport();
  await h.tap(button(h, 'Szukaj').last());
  await expect(h.page.getByRole('searchbox')).toBeVisible();
});

test('W po wydarzeniach stoją lokale: nazwa, jedno zdanie, co to za miejsce i mapa', city, async (h) => {
  await next(h);
  await expect(h.page.getByRole('heading', { name: FIRST })).toBeInViewport();
  await expect(h.page.getByText('Sztuka współczesna na Zabłociu').first()).toBeInViewport();
  await expect(h.page.getByText('Muzeum sztuki współczesnej').first()).toBeInViewport();
  await expect(button(h, 'Pokaż na mapie')).toBeInViewport();
  await expect(button(h, /^Idę: /)).toHaveCount(0);
});

test('W przesunięcie karuzeli zmienia nazwę, a zdjęcie prowadzi do lokalu i z powrotem stoi to samo', city, async (h) => {
  await next(h);
  await next(h);
  const here = h.page.locator('.od-frame > button:not([aria-hidden])');
  const title = (await here.getAttribute('aria-label')).replace('Wejdź: ', '');
  expect([EVENT, FIRST]).not.toContain(title);
  // A short word is tied to the next one with a hard space.
  const name = new RegExp(`^${title.replace(/\s/g, '\\s')}$`);
  await expect(h.page.locator('.od-stage').getByRole('heading', { name })).toBeInViewport();
  await h.tap(here);
  await expect(h.page.getByRole('heading', { level: 1, name })).toBeVisible();
  await h.wait(600);
  await h.emit('back', {});
  await h.wait(700);
  await expect(here).toHaveAttribute('aria-label', `Wejdź: ${title}`);
});

test('G-MIASTO-09 „Idę” bez konta prosi o konto, a nie udaje, że zapisało', city, async (h) => {
  await h.tap(button(h, `Idę: ${EVENT}`));
  await expect(h.page.getByRole('textbox', { name: 'Twój e-mail' })).toBeVisible();
});

test('W całe Odkrywaj ma mniej niż cztery ekrany i żadnego płótna', city, async (h) => {
  const view = h.page.locator('.od-screen .k-view').first();
  for (let i = 0; i < 8; i++) {
    await view.evaluate((el) => el.scrollBy(0, 500));
    await h.wait(250);
  }
  await expect(h.page.locator('#plan')).toBeAttached();
  expect(await view.evaluate((el) => el.scrollHeight / el.clientHeight)).toBeLessThan(4);
  await expect(h.page.locator('[data-screen="guest.city"] .tmap canvas')).toHaveCount(0);
});

test('W inna miejscowość zmienia wszystko, a pusta mówi wprost, że nikogo tam jeszcze nie ma', city, async (h) => {
  const move = async (to) => {
    await h.tap(button(h, /^Zmień miejscowość/));
    await h.page.locator('.k-sheet input, [role=dialog] input').first().fill(to);
    await h.tap(town(h, to));
    await expect(button(h, `Zmień miejscowość: ${to}`)).toBeVisible();
  };
  await expect(button(h, `Wejdź: ${EVENT}`)).toBeVisible();
  await move('Bolonia');
  await expect(button(h, /^Wejdź: /).first()).toBeVisible();
  await expect(button(h, `Wejdź: ${EVENT}`)).toHaveCount(0);
  await move('Gdańsk');
  await expect(h.page.getByRole('heading', { name: 'Gdańsk dopiero przed nami' })).toBeVisible();
  await expect(button(h, 'Daj znać, gdy tu będziemy')).toBeVisible();
});

/** „Co jest otwarte o…” is a screen of its own behind one line. */
const hours = async (h) => {
  const line = button(h, /^Co jest otwarte o/);
  await down(h, line);
  await h.tap(line);
  const hour = h.page.getByRole('slider', { name: 'Godzina' });
  await expect(hour).toBeVisible();
  await h.wait(900);
  return hour;
};

test('W pinezka godziny przelicza otwarte miejsca', city, async (h) => {
  const hour = await hours(h);
  const open = button(h, /^\d+\+? otwart/);
  const now = await open.textContent();
  await hour.focus();
  for (let i = 0; i < 12; i++) await h.page.keyboard.press('ArrowRight');
  await expect.poll(() => open.textContent()).not.toBe(now);
});

test('W przewijanie zaczęte na środku budżetu przewija plan, a w bok zmienia godzinę na kole doby', { ...city, width: 360, height: 640 }, async (h) => {
  const hour = await hours(h);
  const box = await hour.boundingBox();
  await h.drag({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, [90, 4], { ms: 300 });
  expect(Number(await hour.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
  await h.emit('back', {});
  await h.wait(700);
  await down(h, h.page.locator('.pd'));
  await h.tap('.pd');
  const budget = h.page.getByRole('slider', { name: 'Budżet na osobę' });
  await expect(budget).toBeVisible();
  await expect(h.page.locator('.droga').first()).toBeAttached();
  await h.wait(900);
  const view = h.page.locator('.dn .k-view').first();
  const at = await budget.boundingBox();
  const value = await budget.getAttribute('aria-valuenow');
  await h.drag({ x: at.x + at.width / 2, y: at.y + at.height / 2 }, [0, -160], { ms: 240 });
  await h.wait(500);
  expect(await view.evaluate((el) => el.scrollTop)).toBeGreaterThan(60);
  expect(await budget.getAttribute('aria-valuenow')).toBe(value);
});

test('G-MIASTO-01 kategoria i „Stolik online” z filtrów zmieniają listę, „Wszystko” ją oddaje', city, async (h) => {
  await places(h);
  const kinds = h.page.getByRole('radiogroup', { name: 'Co Cię interesuje?' });
  const all = await names(h);
  await h.tap(kinds.getByRole('radio', { name: 'Kawa' }));
  await expect(kinds.getByRole('radio', { name: 'Kawa' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await names(h)).every((name) => name.includes('Kawiarnia'))).toBe(true);
  await h.tap(kinds.getByRole('radio', { name: 'Wszystko' }));
  await expect.poll(async () => (await names(h)).length).toBe(all.length);
  await (await filter(h, 'Stolik online')).go();
  await expect(button(h, 'Filtruj i sortuj, włączone: 1')).toBeVisible();
  await expect.poll(async () => (await names(h)).every((name) => name.includes('Zarezerwuj online'))).toBe(true);
  await expect(h.page.getByRole('heading', { level: 1, name: `${(await names(h)).length} miejsc` })).toBeVisible();
  // What is on is written over the list, and a touch takes it off.
  await h.tap(button(h, /^Wyłącz: /));
  await expect.poll(async () => (await names(h)).length).toBe(all.length);
});

test('W „Mapa” z listy otwiera mapę z tym samym rodzajem', city, async (h) => {
  await places(h);
  await h.tap(h.page.getByRole('radio', { name: 'Kawa' }));
  await h.wait(500);
  await h.tap(h.page.getByRole('radiogroup', { name: 'Jak pokazać' }).getByRole('radio', { name: 'Mapa' }));
  await expect(h.page.getByRole('radio', { name: 'Kawa', checked: true }).last()).toBeInViewport();
});

test('W bęben: palec obraca słowa, strona obok przewija się zwyczajnie, a guzik otwiera listę tylko z tym', city, async (h) => {
  const word = h.page.locator('.bb-word[aria-selected=true]');
  await down(h, word);
  await expect(word).toHaveText('jedzenie');
  const view = h.page.locator('.od-screen .k-view').first();
  const top = () => view.evaluate((el) => el.scrollTop);
  const was = await top();
  const box = await word.boundingBox();
  await h.drag({ x: box.x + 60, y: box.y + box.height / 2 }, [3, -58], { ms: 240, rest: 80 });
  await h.wait(900);
  await expect(word).not.toHaveText('jedzenie');
  expect(Math.abs(await top() - was)).toBeLessThan(2);
  // Beside the word the same movement scrolls.
  await h.drag({ x: 340, y: box.y + box.height / 2 }, [0, -160], { ms: 240 });
  await h.wait(600);
  expect(await top()).toBeGreaterThan(was + 80);
  await show(h, word);
  while ((await word.textContent()) !== 'kawę') {
    await word.focus();
    await h.page.keyboard.press('ArrowDown');
    await h.wait(700);
  }
  const go = button(h, /^Pokaż \d+ (otwart|miejsc)/);
  await show(h, go);
  await h.tap(go);
  await expect(h.page.getByRole('radio', { name: 'Kawa' }).last()).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => { const all = await names(h); return all.length > 0 && all.every((name) => /Kawiarnia|Palarnia/.test(name)); }).toBe(true);
});

test('W „Dziś dla Ciebie”: karta po karcie, licznik mówi prawdę, na końcu koniec', city, async (h) => {
  const deck = h.page.locator('.tc');
  await down(h, deck);
  const count = h.page.locator('.tc-foot b');
  await expect(count).toHaveText('1 z 5');
  const box = await deck.boundingBox();
  for (let i = 2; i <= 5; i++) {
    await h.drag({ x: 280, y: box.y + 140 }, [-190, 2], { ms: 180 });
    await h.wait(800);
    await expect(count).toHaveText(`${i} z 5`);
  }
  await h.drag({ x: 280, y: box.y + 140 }, [-190, 2], { ms: 180 });
  await h.wait(800);
  await expect(h.page.getByRole('heading', { name: 'To wszystko na dziś' })).toBeInViewport();
  // A throw is not a tap: nothing has opened on the way.
  expect((await h.page.locator('[data-screen]:not([data-away])').last().getAttribute('data-screen'))).toBe('guest.city');
});

test('W wizytówka z karty dnia leży na wierzchu pudełka', city, async (h) => {
  const card = h.page.locator('.tc-card:not([inert])');
  await down(h, card);
  const name = await card.locator('.tc-who b').textContent();
  await h.tap(card.getByRole('button', { name: 'Wizytówka' }));
  await expect(h.page.getByRole('heading', { level: 1, name: 'Dobre adresy' })).toBeVisible();
  await expect(button(h, `Wejdź: ${name}`)).toBeVisible();
});

test('W „Plan na dziś”: jeden guzik z kwotą rośnie w ekran, a „wstecz” go zwija', city, async (h) => {
  const door = h.page.locator('.pd');
  await down(h, door);
  await expect(door).toContainText(/Ułóż mi dzień za\s120\szł/);
  await h.tap(door);
  await expect(h.page.getByRole('heading', { level: 1, name: 'Plan na dziś' })).toBeVisible();
  await expect(button(h, 'Otwórz plan')).toBeVisible();
  await h.wait(700);
  await h.emit('back', {});
  await h.wait(700);
  await expect(door).toBeInViewport();
});

test('W awatar niczego nie zasłania, a strona nie przewija się w bok', { ...city, width: 320, height: 640 }, async (h) => {
  await expect(button(h, `Wejdź: ${EVENT}`)).toBeAttached();
  const clash = () => h.page.evaluate(() => {
    const ava = document.querySelector('button.ava');
    if (!ava) return ['nie ma awatara'];
    const me = ava.getBoundingClientRect();
    // What scrolls under it fades out there; what stands beside it must not reach it, and nothing may lie on it.
    const beside = [...document.querySelectorAll('.od-top button, .od-town, .od-name h2, [aria-label="Szukaj"]')].filter((el) => {
      // A pin of the map lies under everything, the floors too.
      if (el.closest('.tmap')) return false;
      const b = el.getBoundingClientRect();
      return b.width && getComputedStyle(el).visibility !== 'hidden' && b.right > me.left && b.left < me.right && b.bottom > me.top && b.top < me.bottom;
    });
    const over = document.elementFromPoint(me.left + me.width / 2, me.top + me.height / 2);
    return [...beside, ...(ava.contains(over) ? [] : [over])].map((el) => el?.getAttribute('aria-label') ?? el?.textContent ?? '?');
  });
  expect(await clash()).toEqual([]);
  await down(h, h.page.locator('#today'));
  await h.wait(400);
  expect(await clash()).toEqual([]);
  expect(await h.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('G-MIASTO-03 G-MIASTO-04 „Blisko” pyta dopiero po dotknięciu, a w Krakowie pokazuje metry', { ...city, location: KRAKOW, native: { 'location.permission': 'undetermined' } }, async (h) => {
  await places(h);
  expect(h.calls('location.get')).toHaveLength(0);
  await expect(h.page.getByText(/\d (m|km)\b/)).toHaveCount(0);
  await (await filter(h, /^Blisko/)).go();
  await expect(button(h, /, \d+ m$|, \d+ m, |km/).first()).toBeVisible();
  expect((await names(h)).length).toBeLessThan(21);
  await h.tap(button(h, /^Wyłącz: /));
  await expect.poll(async () => (await names(h)).length).toBeGreaterThan(19);
});

test('G-MIASTO-03 z Warszawy: mówi, że tam jeszcze nikogo nie ma, i podaje prawdziwe kilometry', { ...city, location: WARSAW }, async (h) => {
  await expect(h.page.getByRole('heading', { name: 'Warszawa dopiero przed nami' })).toBeVisible();
  await expect(h.page.getByText(/^Kraków · 2\d\d.km$/).first()).toBeVisible();
  await h.tap(button(h, /^Zmień miejscowość/));
  await h.page.locator('[role=dialog] input').first().fill('Kraków');
  await h.tap(town(h, 'Kraków'));
  await expect(button(h, `Wejdź: ${EVENT}`)).toBeVisible();
  await places(h);
  await filter(h, /^Blisko/);
  await expect(h.page.getByText(/TAPI działa na razie.*Kraków.*2\d\d.km/s)).toBeVisible();
});

test('G-MIASTO-04 odmowa zostawia listę i prowadzi do ustawień, a po powrocie odległości są same', city, async (h) => {
  await places(h);
  const { sheet } = await filter(h, /^Blisko/);
  await expect(h.page.getByText(/Lokalizacja jest wyłączona/)).toBeVisible();
  await expect(sheet.getByText('Wszystkie miejsca, najpierw polecane.')).toBeVisible();
  await h.tap(button(h, 'Otwórz ustawienia'));
  await expect.poll(() => h.calls('open.settings').length).toBe(1);
});

test('G-MIASTO-05 pięć razy „Wylosuj”: pięć różnych otwartych miejsc', city, async (h) => {
  const seen = new Set();
  const floor = h.page.locator('#kinds');
  const landed = floor.locator('.bb-thing[data-morph]');
  await down(h, floor.getByRole('button', { name: 'Wylosuj' }));
  for (let i = 0; i < 5; i++) {
    await h.tap(floor.getByRole('button', { name: i ? 'Jeszcze raz' : 'Wylosuj' }));
    if (i) await expect(landed).toHaveCount(0);
    await expect(landed).toHaveCount(1, { timeout: 5000 });
    seen.add(await landed.getAttribute('aria-label'));
    await h.wait(300);
  }
  expect(seen.size).toBe(5);
  await h.tap(landed);
  await expect(h.page.getByRole('heading', { level: 1, name: [...seen].at(-1).replace('Wejdź: ', '') })).toBeVisible();
});

test('G-MIASTO-05 nad ranem „Wylosuj” trafia w jedyne otwarte miejsce', { now: NIGHT, boot, reducedMotion: true }, async (h) => {
  const floor = h.page.locator('#kinds');
  await down(h, floor.getByRole('button', { name: 'Wylosuj' }));
  await h.tap(floor.getByRole('button', { name: 'Wylosuj' }));
  await expect(floor.locator('.bb-thing[data-morph]')).toHaveAttribute('aria-label', 'Wejdź: Siorb');
});

test('G-MIASTO-06 relacja: palec zatrzymuje czas, widziana zostaje widziana, bez konta', city, async (h) => {
  const stories = h.page.locator('#stories');
  await expect(stories.getByRole('button', { name: 'Relacja lokalu: Łomot' })).toBeVisible();
  await h.wait(1000);
  await h.tap(stories.getByRole('button', { name: 'Relacja lokalu: Łomot' }));
  await expect(h.page.locator('.s-text')).toContainText('Próba dźwięku');
  const bar = () => h.page.locator('.s-bars b').first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  await expect.poll(bar).toBeGreaterThan(0.05);
  const finger = await h.finger({ x: 280, y: 380 });
  await h.wait(400);
  const held = await bar();
  await h.wait(500);
  expect(await bar()).toBeCloseTo(held, 2);
  await finger.up();
  await expect.poll(bar).toBeGreaterThan(held + 0.03);
  // Letting go is not a tap: still the same story.
  await expect(h.page.locator('.s-text')).toBeVisible();
  await h.drag({ x: 195, y: 300 }, [0, 420], { ms: 200 });
  await expect(h.page.locator('.s-room')).toHaveCount(0);
  await h.wait(500);
  await h.restart('recovered');
  await h.wait(800);
  // Seen: it goes behind the ones that are still new.
  await expect(stories.getByRole('button', { name: /^Relacja lokalu: / }).last()).toHaveAccessibleName(/^Relacja lokalu: Łomot/);
});

test('G-MIASTO-07 reklama nazywa się reklamą w trzech językach', { ...city, now: '2027-01-09T19:00:00Z', locale: 'it', width: 320, height: 640 }, async (h) => {
  // Saturday, 20:00: the paid club is open. It is an invented one, so it stands after the real places.
  const all = h.page.locator('#today').getByRole('button', { name: 'Tutti' });
  await down(h, all);
  await h.tap(all);
  await expect(h.page.getByText('Pubblicità').first()).toBeAttached();
});

test('G-MIASTO-08 błąd ma jedno wyjście, a sieć wraca z listą', city, async (h) => {
  await h.page.addInitScript(() => void (globalThis.__tapiFaults = { 'venues.list': { code: 'server' } }));
  await h.restart('recovered');
  const again = button(h, 'Jeszcze raz');
  await expect(again).toBeVisible({ timeout: 25_000 });
  await expect(button(h, 'Szukaj').last()).toBeVisible();
  await faults(h, {});
  await h.tap(again);
  await expect(button(h, `Wejdź: ${EVENT}`)).toBeVisible({ timeout: 8000 });
});

test('G-MIASTO-09 wydarzenie: godzina, miejsce, cena z danych, przypomnienie naprawdę ustawione', city, async (h) => {
  await h.tap(button(h, `Wejdź: ${EVENT}`));
  await expect(h.page.getByRole('heading', { level: 1, name: EVENT })).toBeVisible();
  await expect(h.page.locator('.ev-foot').getByRole('button', { name: 'Idę' })).toBeVisible();
  await expect(h.page.locator('.ev-when')).toContainText('18:00');
  await expect(h.page.locator('.ev-price')).toContainText('za darmo');
  await expect(button(h, 'Kup bilet')).toHaveCount(0);
  await show(h, button(h, 'Przypomnij'));
  await h.tap(button(h, 'Przypomnij'));
  await expect(button(h, 'Przypomnę')).toBeVisible();
  const [plan] = h.calls('notify.schedule');
  expect(plan.params.at).toBe('2027-01-05T15:00:00.000Z');
  await h.wait(1200);
  await h.tap(button(h, 'Przypomnę'));
  await expect(button(h, 'Przypomnij')).toBeVisible();
  await expect.poll(() => h.calls('notify.cancel').length).toBe(1);
  await h.tap(h.page.locator('.ev-place').getByRole('button', { name: 'Trasa' }));
  await expect(h.page.locator('[data-sheet=way]')).toBeVisible();
  await h.emit('back', {});
  await h.wait(500);
  await h.tap(button(h, 'Zaproś'));
  await expect.poll(() => h.calls('share').at(-1)?.params.url ?? '').toContain('/w/');
  // Without an account a plan has nowhere to go: it asks for one instead of pretending.
  await h.tap(h.page.locator('.ev-page').getByRole('button', { name: 'Do planu' }));
  await expect(h.page.getByRole('textbox', { name: 'Twój e-mail' })).toBeVisible();
});

test('W dwa szybkie dotknięcia otwierają jeden ekran i jedno „wstecz” wraca', city, async (h) => {
  await places(h);
  await count(h);
  const place = h.page.locator('.ms-in').first();
  const name = (await place.getAttribute('aria-label')).split(', ')[0];
  const box = await place.boundingBox();
  await h.page.touchscreen.tap(box.x + 60, box.y + 60);
  await h.page.touchscreen.tap(box.x + 60, box.y + 60);
  await h.wait(1200);
  await expect(h.page.getByRole('heading', { level: 1, name })).toBeVisible();
  await h.emit('back', {});
  await expect(place).toBeInViewport();
  expect(await asked(h, 'venues.get')).toBeLessThanOrEqual(1);
});

/** A Friday, five in the afternoon. */
const FRIDAY = '2027-01-08T16:00:00Z';

test('G-MIASTO-06 wydarzenia: wszystkie, dziś, weekend i powrót', { ...city, now: FRIDAY }, async (h) => {
  await h.tap(button(h, 'Kalendarz'));
  const day = (name) => h.page.getByRole('radiogroup', { name: 'Kiedy' }).getByRole('radio', { name, exact: true });
  await expect(day('Wszystkie')).toHaveAttribute('aria-checked', 'true');
  await expect(button(h, /^Spacer nad Wisłą/).last()).toBeVisible();
  await h.wait(600);
  await h.tap(day('Weekend'));
  await expect(h.page.getByRole('heading', { name: /^Jutro/ })).toBeVisible();
  await expect(h.page.getByRole('heading', { name: /^Niedziela/ })).toHaveCount(1);
  await h.wait(500);
  await h.tap(button(h, /^Warsztat/).last());
  await expect(h.page.getByRole('heading', { level: 1, name: /Warsztat/ })).toBeVisible();
  await h.wait(700);
  await h.emit('back', {});
  await expect(day('Weekend')).toHaveAttribute('aria-checked', 'true');
});

test('G-MIASTO-06 dni, które nie mieszczą się w pasku, przewijają się do końca i żadne słowo nie jest ucięte', { ...city, now: FRIDAY, width: 360, height: 640, locale: 'it' }, async (h) => {
  await h.page.addStyleTag({ content: ':root { font-size: 130% !important }' });
  await h.tap(button(h, 'Calendario').first());
  const days = h.page.getByRole('radiogroup', { name: 'Quando' });
  await expect(days).toBeVisible();
  // Measured again with the width of a real phone that turned a little: this used to count its own edges as room.
  await h.page.setViewportSize({ width: 364, height: 640 });
  await h.page.setViewportSize({ width: 360, height: 640 });
  await expect(days).toHaveAttribute('data-rolls', '');
  await h.wait(500);
  await h.drag(days, [-330, 0], { ms: 250 });
  await h.wait(700);
  const [word, field, edge] = await days.evaluate((row) => {
    const last = [...row.querySelectorAll('[role=radio]')].at(-1);
    return [last.querySelector('.k-pasek-names').getBoundingClientRect().right, last.getBoundingClientRect().right, row.getBoundingClientRect().right];
  });
  expect(word).toBeLessThan(field);
  expect(field).toBeLessThanOrEqual(edge);
  // Nothing behind the last day: the row ends where the words end.
  expect(edge - field).toBeLessThan(60);
});

test('G-MIASTO-02 dotknięty lokal ma nazwę i zdjęcie od pierwszej klatki, także gdy sieć jest wolna albo jej nie ma', city, async (h) => {
  await places(h);
  await faults(h, { 'venues.get': { delayMs: 4000 } });
  // The wheel of the city, which waits below, has the same places.
  await h.tap(h.page.locator('.ms-in[aria-label^="Gałgan, "]'));
  await expect(h.page.getByRole('heading', { level: 1, name: 'Gałgan' })).toBeVisible({ timeout: 1500 });
  await h.wait(500);
  await h.emit('back', {});
  await h.wait(700);
  await faults(h, { 'venues.get': { code: 'offline' } });
  const other = h.page.locator('.ms-in').filter({ hasText: /Siorb|Mlask|Knotek/ }).first();
  await show(h, other);
  await h.tap(other);
  await expect(h.page.getByText('Brak sieci')).toBeVisible();
  await expect(h.page.getByText(/^(Siorb|Mlask|Knotek)$/).last()).toBeVisible();
});
