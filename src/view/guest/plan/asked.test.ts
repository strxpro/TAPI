import assert from 'node:assert/strict';
import test from 'node:test';
import { askedOf, firstAsked, heard, hoursFor, LENGTHS, perPerson, requestOf, stepOf, SUMS, turned } from './asked';
import { understand } from './understand';

const TODAY = '2027-01-08';
const NONE = understand('', TODAY);
const START = firstAsked({ sum: 120, people: 2, each: true }, TODAY, 17 * 60 + 20);
const after = (text: string, was = '', asked = START) => heard(understand(text, TODAY), was ? understand(was, TODAY) : NONE, asked, TODAY, 'PLN');

test('zdanie ustawia tylko to, o czym mówi', () => {
  const asked = after('Kolacja we dwoje w sobotę do 150 zł razem');
  assert.deepEqual([asked.sum, asked.each, asked.people, asked.who, asked.date, asked.start], [150, false, 2, 'pair', '2027-01-09', 18 * 60]);
  assert.equal(perPerson(asked), 7500);
  assert.equal(asked.pace, 'normal');
});
test('pokrętło ruszone po zdaniu zostaje, dopóki zdanie nie powie innej kwoty', () => {
  const said = after('do 150 zł');
  const turnedBy = { ...said, sum: 300 };
  assert.equal(after('do 150 zł z muzyką', 'do 150 zł', turnedBy).sum, 300);
  assert.equal(after('do 80 zł z muzyką', 'do 150 zł', turnedBy).sum, 80);
});
test('obca waluta nie udaje tutejszej, także gdy liczba przyszła przed słowem', () => {
  const typed = after('do 60');
  assert.equal(typed.sum, 60);
  assert.equal(after('do 60 euro', 'do 60', typed).sum, 150);
});
test('skreślone słowo zabiera to, co przyniosło', () => {
  const both = after('kawa i koncert');
  assert.deepEqual(both.interests, ['coffee', 'live_music']);
  assert.deepEqual(after('kawa', 'kawa i koncert', both).interests, ['coffee']);
  assert.equal(after('', 'kawa i koncert', both).interests?.length ?? 0, 0);
});
test('godziny: teraz, jutro, po północy, kilka dni', () => {
  assert.deepEqual(hoursFor(START, TODAY, 1040), { date: TODAY, from: 1050, to: 1290, days: 1, now: true });
  const tomorrow = requestOf({ ...START, date: '2027-01-09' }, TODAY, 1040, 1);
  assert.deepEqual([tomorrow.from, tomorrow.to], ['18:00', '22:00']);
  const late = requestOf({ ...START, start: 22 * 60 }, TODAY, 1040, 1);
  assert.deepEqual([late.from, late.to], ['22:00', '02:00']);
  const trip = requestOf({ ...START, long: LENGTHS.findIndex((one) => 'days' in one && one.days === 3) }, TODAY, 1040, 1, 'krakow');
  assert.deepEqual([trip.days, trip.date, trip.from, trip.firstFrom, trip.to, trip.town], [3, TODAY, '10:00', '17:30', '21:00', 'krakow']);
  const missed = requestOf({ ...START, long: LENGTHS.length - 1 }, TODAY, 20 * 60, 1);
  assert.deepEqual([missed.days, missed.date, missed.firstFrom], [60, '2027-01-09', undefined]);
});
test('kwota na osobę i razem to te same pieniądze', () => {
  assert.equal(turned({ sum: 60, people: 2, each: true }, false), 120);
  assert.equal(turned({ sum: 120, people: 2, each: false }, true), 60);
  assert.equal(stepOf(SUMS.PLN, null), SUMS.PLN.length);
  assert.equal(SUMS.PLN[stepOf(SUMS.PLN, 158)], 150);
});
test('z planu da się wrócić do pytań', () => {
  const request = requestOf({ ...START, sum: 150, who: 'pair' }, TODAY, 1040, 7);
  const back = askedOf(request, true);
  assert.deepEqual([back.sum, back.people, back.who, back.start, LENGTHS[back.long]], [150, 2, 'pair', 1050, { hours: 4 }]);
});
