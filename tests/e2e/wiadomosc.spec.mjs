/** „Zostaw wiadomość” i galeria na karcie lokalu, palcem. */
import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, signIn, top, venue } from './lokal/lib.mjs';

const block = (h) => top(h).locator('[data-part=letter]');
const paper = (h) => h.page.locator('.l-letter').last();
const field = (h) => paper(h).getByRole('textbox', { name: 'Napisz tutaj' });
const button = (h, name) => h.page.getByRole('button', { name }).last();
const letters = async (h, venueId = 'v-hortensja') => (await call(h, 'letters.get', { venueId })).value.letters;
/** The finger finds the block on the page and opens the sheet. */
async function open(h, id = 'v-hortensja') {
  await venue(h, id);
  await block(h).scrollIntoViewIfNeeded();
  await h.wait(500);
  await h.tap(block(h).locator('.l-post'));
  await expect(paper(h)).toBeVisible();
  await h.wait(500);
}

test('gotowe zdanie leci do lokalu, odpowiedź wraca na kartę', phone, async (h) => {
  await signIn(h);
  await open(h);
  await h.tap(button(h, 'Czy można przyjść z psem?'));
  await expect(field(h)).toHaveValue(/przyjść\sz\spsem/);
  await h.tap(button(h, 'Wyślij'));
  await expect(h.page.getByText('Poleciało')).toBeVisible();
  expect((await letters(h)).map(({ text }) => text)).toEqual(['Czy można przyjść z psem?']);
  await h.tap(button(h, 'Gotowe'));
  await expect(block(h)).toContainText('Czeka na odpowiedź');
  // The sample venue writes back by itself.
  await expect(block(h).getByRole('heading')).toHaveText('Odpowiedzieli Ci', { timeout: 25_000 });
});

// The sheet with the ways in is another folder: here only that it is asked for, and that nothing pretends to be sent.
test('bez konta: słowa zostają, a aplikacja prosi o wejście', phone, async (h) => {
  await open(h);
  await expect(paper(h)).toContainText('Wejdziesz na konto i wiadomość poleci sama');
  await field(h).fill('Zostawiłam u Was parasolkę.');
  await h.tap(button(h, 'Wyślij'));
  await expect.poll(() => h.page.evaluate(() => window.router.nav.sheets.at(-1)?.sheet)).toBe('sign-in');
  await expect(h.page.getByText('Poleciało')).toHaveCount(0);
});

test('bez sieci nic nie udaje wysłania, a słowa zostają', phone, async (h) => {
  await signIn(h);
  await open(h);
  await field(h).fill('Macie wolny stolik?');
  await faults(h, { 'letters.send': { code: 'offline' } });
  await h.tap(button(h, 'Wyślij'));
  await expect(paper(h).getByRole('alert')).toBeVisible();
  await expect(field(h)).toHaveValue('Macie wolny stolik?');
  await expect(h.page.getByText('Poleciało')).toHaveCount(0);
  await faults(h, {});
  expect(await letters(h)).toEqual([]);
  await h.tap(button(h, 'Wyślij'));
  await expect(h.page.getByText('Poleciało')).toBeVisible();
});

test('„Dla wszystkich” bez wizyty mówi, jak do tego dojść; rozmowę da się usunąć', phone, async (h) => {
  await signIn(h);
  await call(h, 'letters.send', { venueId: 'v-hortensja', text: 'Dzień dobry' });
  await open(h);
  await h.tap(h.page.getByRole('radio', { name: 'Dla wszystkich' }).last());
  await h.wait(700);
  const review = (await call(h, 'venues.get', { venueId: 'v-hortensja' })).value.my;
  if (review.canReview || review.review) await expect(paper(h)).toContainText('To opinia. Zobaczy ją każdy');
  else await expect(paper(h)).toContainText('Opinię zostawisz po wizycie');
  await h.tap(h.page.getByRole('radio', { name: 'Do lokalu' }).last());
  await h.wait(700);
  await h.tap(button(h, 'Usuń rozmowę'));
  await h.tap(button(h, 'Usuń'));
  await expect.poll(async () => (await letters(h)).length).toBe(0);
});

test('lokal z listy: nikt tu nie czyta, jest telefon i zaproszenie', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-cukiernia-bajka');
  await block(h).scrollIntoViewIfNeeded();
  await expect(block(h)).toContainText('Wiadomości nikt tu jeszcze nie czyta');
  // What can be done there comes before anything to read.
  expect(await block(h).evaluate((el) => el.compareDocumentPosition(el.parentElement.querySelector('[data-part=hours]')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
  await h.tap(block(h).getByRole('button', { name: 'Zadzwoń' }));
  await expect.poll(() => h.calls('open.url').at(-1)?.params.url ?? '').toContain('tel:');
  await h.tap(block(h).getByRole('button', { name: 'Zaproś ten lokal' }));
  await expect(block(h)).toContainText('Zaproszenie zapisane');
  expect((await call(h, 'letters.send', { venueId: 'v-cukiernia-bajka', text: 'Halo' })).code).toBe('not_allowed');
});

test('galeria: dotknięte zdjęcie otwiera pełny ekran', phone, async (h) => {
  await venue(h, 'v-hortensja');
  const album = top(h).locator('[data-part=photos]');
  await album.scrollIntoViewIfNeeded();
  await h.wait(400);
  await h.tap(album.getByRole('button').nth(1));
  await expect.poll(() => screenName(h)).toBe('guest.photos');
});
for (const [name, more] of [['360 px, litery 130%, ciemno', { width: 360, height: 640, theme: 'dark', letters: 1.3 }], ['mniej ruchu', { reducedMotion: true }]]) {
  test(`arkusz się mieści i działa: ${name}`, { ...phone, ...more }, async (h) => {
    await signIn(h);
    if (more.letters) await h.page.evaluate((by) => { document.documentElement.style.fontSize = `${by * 100}%`; }, more.letters);
    await open(h);
    const out = await paper(h).evaluate((el) => [...el.querySelectorAll('button, p, label')].filter((one) => { const box = one.getBoundingClientRect(); return box.width > 0 && (box.right > innerWidth + 1 || box.left < -1); }).map((one) => one.textContent.slice(0, 40)));
    expect(out).toEqual([]);
    await h.tap(button(h, 'Macie coś bez glutenu?'));
    await h.tap(button(h, 'Wyślij'));
    await expect(h.page.getByText('Poleciało')).toBeVisible();
  });
}
