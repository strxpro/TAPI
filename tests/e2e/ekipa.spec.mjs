/** „Znajomi”: people, invitations, blocks, groups, the ranking and a friend's page. Stories and capsules: relacje-znajomych, kapsula. */
import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, sheet, show, signIn, top } from './ekipa/lib.mjs';

const dialog = (h) => h.page.locator('[role=dialog]').last();
const button = (at, name) => at.getByRole('button', { name, exact: typeof name === 'string' });
const crew = async (h, part) => {
  await h.page.evaluate(() => window.router.select('guest.crew'));
  await h.wait(700);
  if (part) { await h.tap(top(h).locator('.zn-parts').getByRole('tab', { name: new RegExp(part) }).or(top(h).locator('.zn-parts').getByRole('button', { name: new RegExp(part) })).or(top(h).locator('.zn-parts').getByRole('radio', { name: new RegExp(part) })).first()); await h.wait(700); }
};
const reach = async (h, what) => {
  await what.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  await h.tap(what);
};
const friends = async (h) => (await call(h, 'friends.list')).value;
const other = 'druga@example.org';
/** One „+” on both parts of the tab. */
const plus = (h) => top(h).locator('.zn-top .k-iconbutton');

test('G-EKIPA-01 G-01 bez konta ekran zaprasza, a kod nie wymaga konta', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  await crew(h);
  await expect(top(h).getByRole('heading', { level: 1 })).toContainText('Znajomi');
  await expect(top(h).getByText(/online|aktywn/i)).toHaveCount(0);
  await expect(button(top(h), 'Załóż konto')).toBeVisible();
  // The second time the sheet is already loaded: the cursor has to stand in the field just the same.
  for (const _ of [1, 2]) {
    await h.tap(button(top(h), 'Mam kod'));
    await expect(dialog(h).locator('input')).toBeFocused();
    await h.page.keyboard.type('ZZZZ2222');
    await expect(dialog(h).getByText(/Nie znamy takiego kodu/)).toBeVisible();
    await h.page.keyboard.press('Escape');
    await expect(h.page.locator('[role=dialog]')).toHaveCount(0);
  }
});

test('kod stałej ekipy działa w tym samym polu co kod wieczoru i znajomego', phone, async (h) => {
  await signIn(h);
  const { value: list } = await call(h, 'friends.list');
  const { value: talk } = await call(h, 'talks.create', { name: 'Trzecia zmiana', personIds: [list[0].id] });
  expect(talk?.code ?? '').not.toBe('');
  await crew(h);
  await h.page.evaluate(() => window.sheets.open('crew-code', {}));
  await expect(dialog(h).getByText('Osiem znaków')).toBeVisible();
  await h.wait(900);
  await h.page.keyboard.type(talk.code);
  await expect(top(h).getByText('Trzecia zmiana').first()).toBeVisible();
});

test('G-EKIPA-01 G-EKIPA-05 każdy znajomy jest na ekranie raz: kto jest na mieście, na dużej karcie, reszta na liście z samym dniem', phone, async (h) => {
  await signIn(h);
  await crew(h);
  const list = await friends(h);
  expect(list.length).toBeGreaterThan(1);
  const { value: here } = await call(h, 'friends.here');
  expect(here.friends.length).toBeGreaterThan(0);
  await expect(top(h).locator('.zn-now')).toHaveCount(here.friends.length);
  for (const { person, venue } of here.friends) {
    const card = top(h).locator('.zn-now', { hasText: person.name.split(' ')[0] });
    await expect(card).toContainText(venue?.name ?? 'Na mapie');
    await expect(card).toContainText('do ');
  }
  const quiet = list.filter(({ id }) => !here.friends.some(({ person }) => person.id === id));
  await expect(top(h).locator('.zn-row')).toHaveCount(quiet.length);
  // Whoever is not „Jestem tu” has a day at most, never an hour.
  for (const { name } of quiet) expect(await top(h).locator('.zn-row', { hasText: name }).innerText()).not.toMatch(/\d{1,2}:\d{2}/);
});

test('G-EKIPA-08 „Idę tam” mówi znajomemu, kiedy będę, i zamienia się w drogę do niego', phone, async (h) => {
  await signIn(h);
  await crew(h);
  const { value: here } = await call(h, 'friends.here');
  const card = top(h).locator('.zn-now').first();
  await expect(card.getByRole('status')).toContainText(/dowie się, że będziesz o\s\d{1,2}:\d{2}/);
  await h.tap(button(card, 'Idę tam'));
  await expect(card.getByRole('status')).toContainText(/ wie: \d{1,2}:\d{2}/);
  const { value } = await call(h, 'talks.messages', { talkId: here.friends[0].talkId });
  expect((value.messages ?? value.items).some(({ me, content }) => me && content.type === 'eta')).toBe(true);
  await h.wait(500);
  await h.tap(button(card, 'Pokaż drogę'));
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'way');
});

test('jedna godzina wszędzie: zmieniona w drodze zmienia się na karcie i w rozmowie, a „Jednak nie idę” ją odwołuje', phone, async (h) => {
  await signIn(h);
  await crew(h);
  const { value: here } = await call(h, 'friends.here');
  const [{ talkId, person }] = here.friends;
  const etas = async () => (await call(h, 'talks.messages', { talkId })).value.items.filter(({ me, content }) => me && content.type === 'eta');
  const card = top(h).locator('.zn-now').first();
  await h.tap(button(card, 'Idę tam'));
  const first = (await card.getByRole('status').innerText()).match(/\d{1,2}:\d{2}/)[0];
  await h.wait(500);
  await h.tap(button(card, 'Pokaż drogę'));
  const way = h.page.locator('[data-sheet=way]');
  await expect(way.getByRole('status')).toContainText(`wie: ${first}`);
  const move = way.getByRole('button', { name: /^Zmień na \d{1,2}:\d{2}$/ });
  const second = (await move.innerText()).match(/\d{1,2}:\d{2}/)[0];
  expect(second).not.toBe(first);
  await h.wait(500);
  await h.tap(move);
  await expect(way.getByRole('status')).toContainText(`wie: ${second}`);
  await expect(move).toHaveCount(0);
  expect(await etas()).toHaveLength(1);
  await h.page.evaluate(() => window.router.back());
  await h.wait(600);
  await expect(card.getByRole('status')).toContainText(`wie: ${second}`);
  await h.tap(button(card, 'Jednak nie idę'));
  await expect(button(card, 'Idę tam')).toBeVisible();
  await expect.poll(async () => (await etas()).length).toBe(0);
  const last = (await call(h, 'talks.messages', { talkId })).value.items.filter(({ me }) => me).sort((a, b) => a.no - b.no).at(-1);
  expect(last.content).toMatchObject({ type: 'text', text: 'Jednak nie dam rady.' });
  // The same way out from the conversation itself.
  await h.wait(3500);
  await h.tap(button(card, 'Idę tam'));
  await show(h, 'guest.talk', { talkId });
  await h.tap(button(top(h), 'Jednak nie idę'));
  await expect.poll(async () => (await etas()).length).toBe(0);
  await crew(h);
  await expect(button(top(h).locator('.zn-now', { hasText: person.name.split(' ')[0] }), 'Idę tam')).toBeVisible();
});

test('dymek przy osobie otwiera rozmowę, a cały wiersz jej stronę', phone, async (h) => {
  await signIn(h);
  await crew(h);
  const row = top(h).locator('.zn-row').first();
  const name = await row.locator('.zn-row-main > b').innerText();
  await reach(h, button(row, `Napisz do: ${name}`));
  await expect.poll(() => screenName(h)).toBe('guest.talk');
  await crew(h);
  await reach(h, top(h).locator('.zn-row-in').first());
  await expect.poll(() => screenName(h)).toBe('guest.friend');
});

test('dwudziestu znajomych: najpierw kilku, reszta na życzenie, a imienia szuka się od razu', phone, async (h) => {
  // The first person of the sample has friends already, the second one has nobody.
  await signIn(h);
  await signIn(h, other, 'Kasia');
  const { value: invite } = await call(h, 'friends.invite', {});
  const names = ['Aniela', 'Bartek', 'Celina', 'Dawid', 'Ewa', 'Filip', 'Gosia', 'Hubert', 'Iga', 'Janek'];
  for (const [i, name] of names.entries()) {
    await signIn(h, `kto${i}@example.org`, name);
    await call(h, 'friends.accept', { code: invite.code });
  }
  await signIn(h, other, 'Kasia');
  await crew(h);
  await expect(top(h).locator('.zn-row')).toHaveCount(6);
  await reach(h, button(top(h), `Pokaż wszystkich (${names.length})`));
  await expect(top(h).locator('.zn-row')).toHaveCount(names.length);
  await top(h).getByRole('searchbox').or(top(h).locator('input')).first().fill('jan');
  await expect(top(h).locator('.zn-row')).toHaveCount(1);
  await top(h).locator('input').first().fill('nikt_taki_nie_istnieje');
  await expect(top(h).locator('.zn-row')).toHaveCount(0);
  // A stranger's nick is looked up only when asked for.
  await expect(top(h).getByText(/Nikt nie ma nicku/)).toHaveCount(0);
  await top(h).locator('input').first().fill('nikt_taki');
  await h.tap(button(top(h), 'Szukaj @nikt_taki w TAPI'));
  await expect(top(h).getByText('Nikt nie ma nicku @nikt_taki')).toBeVisible();
});

test('Rozmowy: najbliższy wieczór na górze, kapsuły i grupy pod spodem, a „+” zaczyna od ludzi', phone, async (h) => {
  await signIn(h);
  await crew(h, 'Rozmowy');
  const { value: rooms } = await call(h, 'rooms.mine');
  await expect(top(h).locator('.zn-big').first()).toContainText(rooms[0].name);
  await h.tap(plus(h));
  await h.wait(600);
  const list = await friends(h);
  const face = (name) => dialog(h).locator('.t-heads > button', { hasText: name });
  await expect(dialog(h).locator('.t-heads > button')).toHaveCount(list.length + 1);
  for (const way of ['Wieczór', 'Kapsuła czasu']) await expect(dialog(h).locator('.zn-extra', { hasText: way })).toBeVisible();
  // One is a conversation, two are a group, and the faces never move under the finger.
  const second = await face(list[1].name).boundingBox();
  await h.tap(face(list[0].name));
  await expect(button(dialog(h), `Napisz do: ${list[0].name}`)).toBeVisible();
  await h.wait(400);
  expect(Math.abs((await face(list[1].name).boundingBox()).y - second.y)).toBeLessThan(2);
  await h.tap(face(list[1].name));
  await h.tap(button(dialog(h), 'Załóż grupę: 2 osoby i Ty'));
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'talk-new');
  await expect(dialog(h).getByLabel('Nazwa grupy')).toHaveValue(new RegExp(`${list[0].name}, ${list[1].name}`));
  await h.wait(600);
  await h.tap(button(dialog(h), 'Załóż grupę'));
  await expect.poll(() => screenName(h)).toBe('guest.talk');
  await crew(h, 'Rozmowy');
  await expect(top(h).locator('.zn-talk', { hasText: list[0].name }).first()).toContainText('Grupa założona');
  await h.tap(plus(h));
  await h.wait(600);
  await h.tap(dialog(h).locator('.zn-extra', { hasText: 'Wieczór' }));
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'crew-new');
  await crew(h, 'Rozmowy');
  await reach(h, top(h).locator('.zn-big', { hasText: 'Kapsuły czasu' }));
  await expect.poll(() => screenName(h)).toBe('guest.capsules');
  await crew(h, 'Rozmowy');
  await reach(h, top(h).locator('.zn-line', { hasText: 'Grupy w okolicy' }));
  await expect.poll(() => screenName(h)).toBe('guest.groups');
});

test('G-EKIPA-03 dodanie po nicku: prośba, cisza po odmowie, zgoda łączy oboje', phone, async (h) => {
  await signIn(h);
  await signIn(h, other, 'Kasia');
  await call(h, 'profile.update', { handle: 'kasia_je' });
  await signIn(h);
  await crew(h);
  await h.tap(plus(h));
  await h.wait(600);
  await h.tap(button(dialog(h), 'Dodaj osobę'));
  await h.wait(800);
  const field = dialog(h).getByLabel(/^Znasz nick/);
  await h.tap(field);
  // While a nick is being written there is only the field and its button: the keyboard covers nothing.
  await expect(dialog(h).getByRole('button', { name: 'Kopiuj link' })).toHaveCount(0);
  await field.fill('Kasia Nowak');
  await expect(dialog(h).getByText(/Po imieniu i\snazwisku nie szukamy/)).toBeVisible();
  await expect(button(dialog(h), 'Wyślij link')).toBeVisible();
  await field.fill('kasia_je');
  await h.tap(button(dialog(h), 'Szukaj @kasia_je w TAPI'));
  await h.tap(button(dialog(h).locator('.zn-ask'), 'Dodaj'));
  await expect.poll(async () => (await call(h, 'friends.asks')).value.mine.length).toBe(1);
  // Her side: two answers, and a refusal that I never hear about.
  await signIn(h, other, 'Kasia');
  await crew(h);
  await expect(top(h).locator('.zn-ask')).toContainText('Ola');
  await h.tap(button(top(h).locator('.zn-ask'), 'Nie teraz, Ola'));
  await expect(top(h).locator('.zn-ask')).toHaveCount(0);
  await signIn(h);
  expect((await call(h, 'friends.asks')).value.mine).toHaveLength(1);
  expect((await friends(h)).map(({ name }) => name)).not.toContain('Kasia');
  await call(h, 'friends.cancelAsk', { askId: (await call(h, 'friends.asks')).value.mine[0].id });
});

test('G-EKIPA-03 zgoda na prośbę dodaje osobę do listy od razu', phone, async (h) => {
  await signIn(h);
  await call(h, 'profile.update', { handle: 'ola_je' });
  await signIn(h, other, 'Kasia');
  await call(h, 'friends.ask', { handle: 'ola_je' });
  await signIn(h);
  await crew(h);
  await h.tap(button(top(h).locator('.zn-ask'), 'Dodaj'));
  await expect(top(h).locator('.zn-row', { hasText: 'Kasia' })).toBeVisible();
  await expect(top(h).locator('.zn-ask')).toHaveCount(0);
});

test('G-EKIPA-01 konto bez znajomych dostaje zaproszenie, nie pustkę', phone, async (h) => {
  await signIn(h);
  await signIn(h, other, 'Kasia');
  await crew(h);
  await h.tap(button(top(h), 'Dodaj pierwszą osobę'));
  await h.wait(900);
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'crew-invite');
  await h.tap(button(dialog(h), 'Wyślij link'));
  await expect.poll(() => h.calls('share.text').length).toBe(1);
  expect(h.calls('share.text')[0].params.url).toMatch(/^https:\/\/tapi\.app\/z\/[A-Z0-9]{8}$/);
});

test('G-EKIPA-02 zaproszenie mówi prawdę o ważności, a dotknięcie kodu kopiuje sam kod', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'crew-invite', { kind: 'friend' });
  await expect(dialog(h).getByText(/Link działa\s7\sdni\si\sdla\s20\sosób/)).toBeVisible();
  await expect(dialog(h).getByText(/zł/)).toHaveCount(0);
  await reach(h, dialog(h).getByRole('button', { name: /^Kod / }));
  await expect.poll(() => h.calls('clipboard.set').at(-1)?.params.text ?? '').toMatch(/^[A-Z0-9]{8}$/);
  await h.tap(button(dialog(h), 'Kopiuj link'));
  await expect.poll(() => h.calls('clipboard.set').at(-1)?.params.text ?? '').toMatch(/^https:\/\/tapi\.app\/z\/[A-Z0-9]{8}$/);
});

test('jedno pole przy dodawaniu zna też kod i cały link', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'crew-invite', { kind: 'friend' });
  const field = dialog(h).getByLabel(/^Znasz nick/);
  await field.fill('ZZZZ2222');
  await h.tap(dialog(h).locator('.zn-nick .k-button'));
  await expect(dialog(h).getByText(/Nikt nie ma nicku|Nie znamy takiego kodu/).first()).toBeVisible();
  await field.fill('https://tapi.app/p/PATEK234');
  await h.tap(button(dialog(h), 'Otwórz zaproszenie'));
  await expect.poll(() => screenName(h)).not.toBe('guest.home');
});

test('G-EKIPA-03 blokada zdejmuje z listy, odblokowanie jest w tym samym miejscu', phone, async (h) => {
  await signIn(h);
  const [{ name }] = await friends(h);
  const names = async () => (await friends(h)).map((one) => one.name);
  await crew(h);
  await reach(h, top(h).locator('.zn-row-in', { hasText: name }));
  await expect.poll(() => screenName(h)).toBe('guest.friend');
  await h.wait(700);
  await h.tap(button(top(h), `Więcej: ${name}`));
  await h.wait(600);
  await h.tap(button(dialog(h), 'Zablokuj'));
  await h.wait(500);
  expect(await names()).toContain(name);
  await h.tap(button(dialog(h), 'Zablokuj'));
  await expect.poll(names).not.toContain(name);
  await crew(h);
  await sheet(h, 'crew-friends', {});
  await expect(dialog(h).getByText('Zablokowani')).toBeVisible();
  await h.tap(dialog(h).getByRole('button', { name: `Odblokuj: ${name}` }));
  await expect.poll(async () => (await call(h, 'friends.blocked')).value.length).toBe(0);
});

test('arkusz osoby: Napisz i Idę tam od razu, a usuwanie, blokada i zgłoszenie o jedno dotknięcie dalej', phone, async (h) => {
  await signIn(h);
  await crew(h);
  const { value: here } = await call(h, 'friends.here');
  await sheet(h, 'crew-person', { personId: here.friends[0].person.id });
  for (const first of ['Napisz', 'Idę tam', 'Zobacz stronę']) await expect(button(dialog(h), first)).toBeVisible();
  for (const last of ['Usuń ze znajomych', 'Zablokuj', 'Zgłoś']) await expect(button(dialog(h), last)).toHaveCount(0);
  await reach(h, button(dialog(h), 'Usuń, zablokuj albo zgłoś'));
  for (const last of ['Usuń ze znajomych', 'Zablokuj', 'Zgłoś']) await expect(button(dialog(h), last)).toBeVisible();
});

test('liczba przy zakładce na dole jest sumą liczb w środku', phone, async (h) => {
  await signIn(h);
  await crew(h);
  const inside = (await top(h).locator('.zn-parts .zn-count').allInnerTexts()).reduce((sum, one) => sum + Number(one), 0);
  expect(inside).toBeGreaterThan(0);
  const { value: badge } = await call(h, 'friends.badge');
  expect(badge.talks + badge.asks + (badge.groupAsks ?? 0) + (badge.capsules ?? 0)).toBe(inside);
  await expect(h.page.locator('nav').getByRole('tab', { name: /Znajomi/ }).or(h.page.locator('nav button', { hasText: 'Znajomi' })).first()).toContainText(String(inside));
});

test('mały telefon: pusta zakładka i strona osoby pokazują główny guzik bez przewijania', { ...phone, width: 360, height: 640 }, async (h) => {
  await signIn(h);
  const { value: here } = await call(h, 'friends.here');
  const there = new Set(here.friends.map(({ person }) => person.id));
  const seen = async (what) => {
    const box = await what.boundingBox();
    const shelf = await h.page.locator('nav').last().boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(shelf.y + 1);
  };
  await show(h, 'guest.friend', { personId: (await friends(h)).find(({ id }) => !there.has(id)).id });
  await seen(button(top(h), 'Napisz'));
  await show(h, 'guest.friend', { personId: here.friends[0].person.id });
  await seen(button(top(h), 'Idę tam'));
  await signIn(h, other, 'Kasia');
  await crew(h);
  await seen(button(top(h), 'Dodaj pierwszą osobę'));
});

test('strona znajomego: tylko to, co ta osoba pokazuje, i trzy rzeczy do zrobienia razem', phone, async (h) => {
  await signIn(h);
  const { value: here } = await call(h, 'friends.here');
  const { person } = here.friends[0];
  const { value: page } = await call(h, 'friends.page', { personId: person.id });
  await show(h, 'guest.friend', { personId: person.id });
  await expect(top(h).getByRole('heading', { level: 1 })).toContainText(person.name.split(' ')[0]);
  await expect(button(top(h).locator('.zn-now'), 'Idę tam')).toBeVisible();
  if (page.ranking) await expect(top(h).locator('.zn-end')).toContainText(`${page.ranking.place}. miejsce`);
  await expect(top(h).locator('.ka-tile')).toHaveCount(page.capsules.length);
  await h.tap(button(top(h), 'Napisz'));
  await expect.poll(() => screenName(h)).toBe('guest.talk');
});

test('G-EKIPA-09 grupa z okolicy: prośba, cofnięcie, a ludzi z zewnątrz nie widać', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.groups');
  const group = top(h).locator('.zn-group', { has: h.page.getByRole('button', { name: 'Poproś o wejście' }) }).first();
  await group.scrollIntoViewIfNeeded();
  const name = await group.locator('b').first().innerText();
  const same = top(h).locator('.zn-group', { hasText: name });
  await expect(same.locator('.k-person')).toHaveCount(0);
  await reach(h, button(group, 'Poproś o wejście'));
  await expect(same.getByText('Prośba wysłana')).toBeVisible();
  await reach(h, button(same, 'Cofnij'));
  await expect(button(same, 'Poproś o wejście')).toBeVisible();
});

test('G-EKIPA-09 grupy da się szukać i zawęzić tematem', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.groups');
  const before = await top(h).locator('.zn-group').count();
  expect(before).toBeGreaterThan(1);
  await h.tap(button(top(h).locator('.zn-topics'), 'Kawa'));
  await h.wait(500);
  expect(await top(h).locator('.zn-group').count()).toBeLessThan(before);
  await top(h).locator('.zn-find input').fill('czegoś takiego nie ma');
  await expect(top(h).getByText('Nie ma takiej grupy')).toBeVisible();
  await reach(h, button(top(h), 'Pokaż wszystkie'));
  await expect(top(h).locator('.zn-group')).toHaveCount(before);
});

test('G-EKIPA-02 zaproszenie z linku widać przed dołączeniem i bez konta', { ...phone, boot: { start: 'recovered', opened: { from: 'link', url: 'tapi://p/PATEK234' } } }, async (h) => {
  await expect.poll(() => screenName(h)).toBe('guest.invite');
  await expect(top(h).getByRole('heading', { level: 1 })).toContainText('Piątek');
  await expect(top(h).getByText(/zaprasza/)).toBeVisible();
  await h.tap(button(top(h), 'Dołącz'));
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'sign-in');
});

test('G-EKIPA-02 po zalogowaniu w trakcie dołącza samo i dopiero wtedy', phone, async (h) => {
  await signIn(h);
  await signIn(h, other, 'Kasia');
  await h.page.evaluate(() => window.data.engine.auth.signOut());
  await h.wait(1200);
  await show(h, 'guest.invite', { code: 'PATEK234', kind: 'room' });
  await h.tap(button(top(h), 'Dołącz'));
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'sign-in');
  await signIn(h, other, 'Kasia');
  await expect.poll(async () => (await call(h, 'rooms.get', { roomId: 'r-piatek' })).value?.people.some(({ name, me }) => me && name === 'Kasia'), { timeout: 8000 }).toBe(true);
});

test('G-EKIPA-02 zły link mówi po ludzku i ma wyjście', phone, async (h) => {
  await show(h, 'guest.invite', { kind: 'room', code: 'ZZZZ2222' });
  await expect(top(h).getByRole('heading', { level: 1 })).toBeVisible();
  await expect(top(h).getByText(/zaznaczone pola/)).toHaveCount(0);
  expect(await top(h).getByRole('button').count()).toBeGreaterThan(1);
});

test('G-EKIPA-04 ranking z prawdziwych punktów, można się ukryć', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.ranking');
  const { value } = await call(h, 'friends.ranking', { period: 'month' });
  const rows = value.rows ?? value.items ?? value;
  expect(rows.length).toBeGreaterThan(1);
  await expect(top(h).locator('.zn-rank')).toHaveCount(rows.length);
  await expect(top(h).getByText('Ty', { exact: true })).toBeVisible();
  const visible = top(h).getByRole('switch', { name: /Pokazuj mnie w rankingu/ });
  await expect(visible).toBeChecked();
  await reach(h, visible);
  await expect(visible).not.toBeChecked();
  await expect.poll(async () => (await call(h, 'session.get')).value.me.privacy.inFriendsRanking).toBe(false);
});

test('G-EKIPA-04 pierwszego dnia miesiąca nikt nie ma punktów, a droga do rankingu zostaje', { ...phone, now: '2027-01-01T20:30:00Z' }, async (h) => {
  await signIn(h);
  await crew(h, 'Ludzie');
  const row = top(h).locator('.zn-rankrow');
  await expect(row).toHaveText('W tym miesiącu wszyscy startują od zera');
  await reach(h, row);
  await expect.poll(() => screenName(h)).toBe('guest.ranking');
});

test('G-EKIPA W-01 brak sieci: zdanie, ponowienie i wyjście', phone, async (h) => {
  await signIn(h);
  await faults(h, { 'friends.ranking': { code: 'offline' } });
  await show(h, 'guest.ranking');
  await expect(top(h).getByText('Brak sieci')).toBeVisible();
  await h.tap(button(top(h), 'Jeszcze raz'));
  await expect(top(h).getByText('Brak sieci')).toBeVisible();
  // The network is back: the list comes, by the button or by itself.
  await faults(h, {});
  await button(top(h), 'Jeszcze raz').tap({ timeout: 1500 }).catch(() => undefined);
  await expect(top(h).getByText('Ty', { exact: true })).toBeVisible();
});

test('pierwsza osoba: prośba o moje zdjęcie ma okrągłą twarz i prowadzi do „Twój profil”', { ...phone, width: 360, height: 640 }, async (h) => {
  await signIn(h);
  await signIn(h, other, 'Nela');
  const { code } = (await call(h, 'friends.invite', {})).value;
  await signIn(h, 'ktos@example.org', 'Aniela');
  await call(h, 'friends.accept', { code });
  await signIn(h, other, 'Nela');
  await show(h, 'guest.crew');
  const ask = top(h).getByRole('button', { name: /^Dodaj zdjęcie albo awatar/ });
  const face = await ask.locator('.k-person').boundingBox();
  expect(Math.abs(face.width - face.height)).toBeLessThan(1);
  await ask.evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap(ask);
  await expect(h.page.locator('[data-screen="guest.profile"]').getByRole('button', { name: 'Stwórz awatar' })).toBeVisible();
});
