import assert from 'node:assert/strict';
import test from 'node:test';
import { googlePage } from './maps-link';

const place = { name: 'Restauracja & Pizzeria „Zamkowa”', address: 'ul. Zamkowa 5', town: { name: { pl: 'Skoczów' } }, listed: true };

test('a real place is looked for by name, address and town, written safely', () => {
  const url = new URL(googlePage(place) ?? '');
  assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/search/');
  assert.deepEqual([...url.searchParams], [['api', '1'], ['query', 'Restauracja & Pizzeria „Zamkowa”, ul. Zamkowa 5, Skoczów']]);
  assert.equal(new URL(googlePage({ ...place, address: 'ul. Zamkowa 5, 43-430 Skoczów' }) ?? '').searchParams.get('query'), 'Restauracja & Pizzeria „Zamkowa”, ul. Zamkowa 5, 43-430 Skoczów');
});

test('the link of the venue wins, and a made-up place has nothing to open', () => {
  const own = 'https://maps.app.goo.gl/abc';
  assert.equal(googlePage({ ...place, listed: false, links: { googleProfile: own } }), own);
  assert.equal(googlePage({ ...place, links: { googleProfile: own } }), own);
  assert.equal(googlePage({ ...place, listed: false }), null);
  assert.equal(googlePage({ ...place, sample: true }), null);
});
