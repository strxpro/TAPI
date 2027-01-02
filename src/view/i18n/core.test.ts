import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { OpenState, WeekHours } from '../api/contract';
import { checkCopy, dateKey, defineCopy, format, locale, localeForTown, pickLocale, setLocale, startI18n, tie, translator } from './core';

const copy = defineCopy({
  pl: { hi: 'Cześć, {name}', left: { one: 'Zostało {count} miejsce', few: 'Zostały {count} miejsca', many: 'Zostało {count} miejsc' }, plain: 'Kawa i ciasto w ogrodzie' },
  en: { hi: 'Hi, {name}', left: { one: '{count} seat left', other: '{count} seats left' }, plain: 'Coffee and cake' },
  it: { hi: 'Ciao, {name}', left: { one: '{count} posto rimasto', other: '{count} posti rimasti' }, plain: 'Caffè e torta' },
});
/** Spaces that do not break are right on the screen, and unreadable in a test. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
const pl = format('pl');
const en = format('en');
const it = format('it');
const now = Date.parse('2027-01-05T12:00:00Z');

/** Not run: these lines have to be type errors. */
export function wrongUses() {
  const t = translator(copy, 'pl');
  // @ts-expect-error no such key
  t('nope');
  // @ts-expect-error `name` is missing
  t('hi');
  // @ts-expect-error `count` has to be a number
  t('left', { count: '3' });
  // @ts-expect-error a key is missing in English
  defineCopy({ pl: { a: 'a', b: 'b' }, en: { a: 'a' }, it: { a: 'a', b: 'b' } });
  // @ts-expect-error a key that Polish does not have
  defineCopy({ pl: { a: 'a' }, en: { a: 'a', c: 'c' }, it: { a: 'a' } });
  // @ts-expect-error Polish needs three forms
  defineCopy({ pl: { a: { one: '1', other: '2' } }, en: { a: { one: '1', other: '2' } }, it: { a: { one: '1', other: '2' } } });
}

describe('words', () => {
  test('Polish has three forms', () => {
    const t = translator(copy, 'pl');
    const form = (count: number) => plain(t('left', { count })).split(' ').at(-1);
    for (const n of [1]) assert.equal(form(n), 'miejsce', String(n));
    for (const n of [2, 3, 4, 22, 34, 102, 1.5]) assert.equal(form(n), 'miejsca', String(n));
    for (const n of [0, 5, 11, 12, 13, 14, 21, 25, 100, 101, 112, 1000]) assert.equal(form(n), 'miejsc', String(n));
  });

  test('English and Italian have two', () => {
    assert.equal(translator(copy, 'en')('left', { count: 1 }), '1 seat left');
    assert.equal(translator(copy, 'en')('left', { count: 0 }), '0 seats left');
    assert.equal(translator(copy, 'it')('left', { count: 1 }), '1 posto rimasto');
    assert.equal(translator(copy, 'it')('left', { count: 1_000_000 }), '1.000.000 posti rimasti');
  });

  test('values, elements and short words', () => {
    const t = translator(copy, 'pl');
    assert.equal(t('hi', { name: 'Ola {x}' }), 'Cześć, Ola {x}');
    assert.deepEqual(t.rich('hi', { name: 'Ola' }), ['Cześć, ', 'Ola']);
    assert.equal(t('plain'), 'Kawa i\u00a0ciasto w\u00a0ogrodzie');
    assert.equal(tie('A i w domu za 5 zł'), 'A\u00a0i\u00a0w\u00a0domu za 5\u00a0zł');
    assert.equal(tie('Prova suono. I vicini, è tardi e piove'), 'Prova suono. I\u00a0vicini, è\u00a0tardi e\u00a0piove');
  });

  test('checkCopy finds what types cannot', () => {
    assert.deepEqual(checkCopy(copy), []);
    assert.equal(checkCopy({ pl: { a: '{x}' }, en: { a: '' }, it: { a: '{y}' } }).length, 2);
    assert.throws(() => defineCopy({ pl: { a: '{x}' }, en: { a: 'x' }, it: { a: '{x}' } }), /en\.a/);
  });
});

describe('language', () => {
  test('the choice, then the phone, then the browser', () => {
    assert.equal(pickLocale({ saved: 'it', bridge: 'pl', navigator: ['en'] }), 'it');
    assert.equal(pickLocale({ bridge: 'pl', navigator: ['en'] }), 'pl');
    assert.equal(pickLocale({ navigator: ['de-DE', 'it-IT', 'en'] }), 'it');
    assert.equal(pickLocale({ saved: 'xx', navigator: ['de'] }), 'en');
  });

  test('a phone that speaks none of ours: the country of the town, then English', () => {
    assert.equal(pickLocale({ navigator: ['de'], country: 'IT' }), 'it');
    assert.equal(pickLocale({ navigator: ['de', 'pl'], country: 'IT' }), 'pl');
    assert.equal(pickLocale({ bridge: 'en', country: 'PL' }), 'en');
  });

  test('another town: a button for whoever has a language, a change for whoever has none', () => {
    assert.equal(localeForTown('PL', { locale: 'pl', by: 'phone' }), null);
    assert.deepEqual(localeForTown('IT', { locale: 'pl', by: 'phone' }), { locale: 'it', how: 'offer' });
    assert.deepEqual(localeForTown('PL', { locale: 'en', by: 'chosen' }), { locale: 'pl', how: 'offer' });
    assert.deepEqual(localeForTown('IT', { locale: 'en', by: 'guess' }), { locale: 'it', how: 'switch' });
  });

  test('a choice is saved, the start is not', () => {
    const saved: string[] = [];
    startI18n({ locale: 'pl', save: (name) => saved.push(name) });
    setLocale('it');
    setLocale('it');
    assert.equal(locale(), 'it');
    assert.deepEqual(saved, ['it']);
    setLocale('pl');
  });
});

describe('numbers and dates', () => {
  test('money and points', () => {
    assert.equal(plain(pl.money(9900)), '99 zł');
    assert.equal(plain(pl.money(1850)), '18,50 zł');
    assert.equal(plain(en.money(1850)), '18.50 zł');
    assert.equal(plain(pl.money(-500)), '−5 zł');
    assert.equal(plain(pl.money(1234500)), '12 345 zł');
    assert.equal(plain(pl.money(1850, { currency: 'EUR' })), '18,50 €');
    assert.equal(plain(it.money(1200, { currency: 'EUR' })), '12 €');
    assert.equal(plain(en.money(1850, { currency: 'EUR' })), '€18.50');
    assert.equal(plain(en.money(-500, { currency: 'EUR' })), '−€5');
    assert.equal(plain(en.points(1)), '1 pt');
    assert.equal(plain(it.points(20, { sign: true })), '+20 punti');
  });

  test('distance and time', () => {
    assert.equal(plain(pl.distance(3)), '10 m');
    assert.equal(plain(pl.distance(347)), '350 m');
    assert.equal(plain(pl.distance(998)), '1 km');
    assert.equal(plain(pl.distance(1240)), '1,2 km');
    assert.equal(plain(en.distance(12_400)), '12 km');
    assert.equal(plain(pl.duration(80)), '1 godz. 20 min');
    assert.equal(plain(pl.duration(0)), '0 min');
    assert.equal(pl.countdown(581_000), '9:41');
    assert.equal(pl.countdown(-5), '0:00');
    assert.equal(pl.time('2027-01-05T18:30:00Z'), '19:30');
    assert.equal(pl.time('08:00'), '08:00');
    assert.match(plain(format('en', false).time('19:30')), /^7:30 ?pm$/i);
  });

  test('days are counted in the zone of the venue', () => {
    assert.equal(dateKey('2027-01-05T23:30:00Z', 'Europe/Warsaw'), '2027-01-06');
    assert.equal(pl.day('2027-01-05', { now }), 'dziś');
    assert.equal(pl.day('2027-01-05T23:30:00Z', { now }), 'jutro');
    assert.equal(pl.day('2027-01-08', { now }), 'piątek');
    assert.equal(plain(pl.day('2027-02-14', { now })), '14 lutego');
    assert.equal(plain(pl.date('2026-12-12', 'long', { now })), '12 grudnia 2026');
    assert.equal(en.day('2027-01-04', { now }), 'yesterday');
    // The clocks change on 28 March: still one day away.
    assert.equal(pl.daysAway('2027-03-28', { now: Date.parse('2027-03-27T12:00:00Z') }), 1);
  });

  test('how long ago', () => {
    const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
    assert.equal(pl.relative(ago(0), { now }), 'przed chwilą');
    assert.equal(plain(pl.relative(ago(5), { now })), '5 min temu');
    assert.equal(plain(pl.relative(ago(120), { now })), '2 godz. temu');
    assert.equal(plain(pl.relative(ago(-30), { now })), 'za 30 min');
    assert.equal(pl.relative(ago(24 * 60), { now }), 'wczoraj');
    assert.equal(plain(pl.relative(ago(20 * 24 * 60), { now })), '16 grudnia 2026');
    assert.equal(en.relative(ago(0), { now }), 'just now');
  });

  test('opening hours', () => {
    const work = [{ open: '08:00', close: '20:00' }];
    const week: WeekHours = { 1: work, 2: work, 3: work, 4: work, 5: work, 6: [{ open: '10:00', close: '10:00' }], 7: [] };
    assert.deepEqual(pl.week(week).map(({ days, hours }) => `${days} ${hours}`), ['pon.–pt. 08:00–20:00', 'sob. całą dobę', 'niedz. zamknięte']);
    const state = (change: Partial<OpenState>): OpenState => ({ open: false, closesAt: null, opensAt: null, why: 'hours', ...change });
    assert.equal(pl.open(state({ open: true, closesAt: '2027-01-05T21:00:00Z' }), { now }), 'Otwarte do 22:00');
    assert.equal(pl.open(state({ open: true }), { now }), 'Otwarte całą dobę');
    assert.equal(pl.open(state({ opensAt: '2027-01-06T07:00:00Z' }), { now }), 'Zamknięte do jutra, 08:00');
    assert.equal(pl.open(state({ opensAt: '2027-01-08T07:00:00Z' }), { now }), 'Zamknięte do pt. 08:00');
    assert.equal(pl.open(state({ why: 'no_hours' }), { now }), 'Godziny nieznane');
    assert.equal(pl.open(state({ why: 'closed_today' }), { now }), 'Dziś zamknięte');
    assert.equal(it.open(state({ opensAt: '2027-01-05T17:00:00Z' }), { now }), 'Chiuso, apre alle 18:00');
  });
});
