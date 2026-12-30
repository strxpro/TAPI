import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blank, missing, outOfQuiet } from './draft';

const at = (iso: string) => new Date(outOfQuiet(Date.parse(iso))).toISOString();

test('A-WYSLIJ-01: noc od 21:00 do 9:00 przechodzi na rano', () => {
  // Kraków in January is an hour ahead of UTC.
  assert.equal(at('2027-01-13T19:59:00.000Z'), '2027-01-13T19:59:00.000Z');
  assert.equal(at('2027-01-13T20:00:00.000Z'), '2027-01-14T08:00:00.000Z');
  assert.equal(at('2027-01-13T23:30:00.000Z'), '2027-01-14T08:00:00.000Z');
  assert.equal(at('2027-01-14T07:59:00.000Z'), '2027-01-14T08:00:00.000Z');
  assert.equal(at('2027-01-14T08:00:00.000Z'), '2027-01-14T08:00:00.000Z');
});
test('A-WYSLIJ-01: noc zmiany czasu też kończy się o 9:00', () => {
  assert.equal(at('2027-03-27T22:00:00.000Z'), '2027-03-28T07:00:00.000Z');
});
test('A-WYSLIJ-03: brakujący język to taki bez tytułu albo treści', () => {
  assert.deepEqual(missing(blank()), ['en', 'it']);
  assert.deepEqual(missing({ title: { pl: 'A', en: 'A', it: 'A' }, body: { pl: 'B', en: 'B', it: ' ' } }), ['it']);
});
