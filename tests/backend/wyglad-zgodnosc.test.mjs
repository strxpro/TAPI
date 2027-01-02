/**
 * How a photo lies in its window, the thing in front of it, the hue of a venue and the visiting cards: the same steps on
 * the demo and on the database have to give the same answers, and the rules are also written down here as such.
 *
 *   npm test -- backend/wyglad-zgodnosc
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_wyglad_zgodnosc` (TAPI_DB = another word for `tapi`), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isApiError } from '../../src/view/api/contract.ts';
import { TERMS } from '../../src/view/config/business.ts';
import { databaseFor, hasPostgres, startShim } from './shim.mjs';
import { ALWAYS, apart, clock, clockedDatabase, contractChecker, demoWorld, differences, l10n, liveWorld, name, plain, setAhead } from './swiaty.mjs';

const DATABASE = databaseFor('wyglad-zgodnosc');
/** A Tuesday in Warsaw, 10:00. */
const START = Date.parse('2027-01-05T09:00:00Z');

/** Shut on the Tuesday of this story. */
const SUNDAYS = Object.fromEntries(Object.keys(ALWAYS).map((day) => [day, day === '7' ? [{ open: '10:00', close: '12:00' }] : []]));

/** `sendCut`: a file without a background; the photos of the two worlds are always JPEG. */
async function story(world, sendCut) {
  const steps = [];
  async function step(who, method, args = {}) {
    if (steps.length % 50 === 49) await world.rest();
    const api = await world.phone(who);
    const entry = { chapter: 'wygląd', who, method, args };
    steps.push(entry);
    try {
      entry.value = await api.call(method, args);
    } catch (error) {
      if (!isApiError(error)) throw error;
      entry.error = { code: error.code, details: error.details };
    }
    return entry;
  }
  const ask = async (who, method, args) => {
    const { value, error } = await step(who, method, args);
    assert.ok(!error, `${who} ${method} was refused: ${JSON.stringify(error)}`);
    return value;
  };
  const no = async (who, method, args, why) => {
    const { error } = await step(who, method, args);
    const { reason, fields } = error?.details ?? {};
    const said = [error?.code, reason ?? (fields && Object.entries(fields).map(([field, wrong]) => `${field} ${wrong}`).join(', '))].filter(Boolean).join(': ');
    assert.equal(said, why, `${who} ${method} ${JSON.stringify(args)?.slice(0, 160)}`);
  };

  for (const who of ['Ania', 'Ola', 'Ela', 'Basia']) {
    await ask(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, age16: true, birthYear: 1990, offersConsent: false, locale: 'pl' });
    if (who === 'Ania') await world.makeAdmin(who);
  }
  const open = async (who, title, phone) => {
    const { id } = await ask(who, 'biz.venues.create', { name: title, kind: 'cafe', address: 'ul. Próbna 1, Kraków', lat: 50.0501, lng: 19.9401 });
    await ask(who, 'biz.hours.save', { venueId: id, week: title === 'Zamknięte' ? SUNDAYS : ALWAYS, exceptions: [] });
    await ask(who, 'biz.venue.update', { venueId: id, patch: { phone, tagline: l10n('Kawa i ciasto') } });
    return id;
  };
  const okno = await open('Ola', 'Okno', '+48 600 100 200');
  const [photo] = await ask('Ola', 'biz.photos.add', { venueId: okno, photo: { ...(await world.photo('Ola', 'venue')), zoom: 1.2 } });
  assert.equal(photo.zoom, 1.2);
  const look = (more) => ({ venueId: okno, photoId: photo.id, ...more });

  await no('Basia', 'biz.photos.setLook', look({ zoom: 2 }), 'not_allowed: role');
  await no('Ola', 'biz.photos.setLook', { venueId: okno, photoId: 'nie-ma', zoom: 2 }, 'not_found');
  await ask('Ola', 'biz.photos.setLook', look({ focal: { x: 0.25, y: 0.75 }, zoom: 1.5 }));
  await no('Ola', 'biz.photos.setLook', look({ focal: { x: 2, y: 0 } }), 'invalid: focal format');
  await no('Ola', 'biz.photos.setLook', look({ zoom: 0.5 }), 'invalid: zoom format');
  const cut = await sendCut('Ola');
  const [stood] = await ask('Ola', 'biz.photos.setLook', look({ cut: { ...cut, at: { x: 0.51239, y: 0.5, w: 0.4 }, behind: 0.8 } }));
  assert.deepEqual([stood.focal, stood.zoom, stood.cut.at, stood.cut.behind], [{ x: 0.25, y: 0.75 }, 1.5, { x: 0.5124, y: 0.5, w: 0.4 }, 0.8]);
  await ask('Ola', 'biz.photos.setLook', look({ cut: { ...cut, pose: { pin: [0.5, 0.6, 0.9], full: [0.5, 0.7, 1.2] } } }));
  await no('Ola', 'biz.photos.setLook', look({ cut: { ...cut, pose: { pin: [0.5, 0.6, 9], full: [0.5, 0.7, 1.2] } } }), 'invalid: cut.pose format');
  await no('Ola', 'biz.photos.setLook', look({ cut: { ...cut, at: { x: 0.5, y: 0.5, w: 4 } } }), 'invalid: cut.at format');
  await no('Ola', 'biz.photos.setLook', look({ cut: { ...cut, ref: 'public/cut/0123456789abcdef0123.webp' } }), 'invalid: cut.ref unknown');
  await no('Ola', 'biz.photos.setLook', look({ cut: {} }), 'invalid: cut.ref required');
  assert.equal((await ask('Ola', 'biz.photos.setLook', look({ cut: null })))[0].cut, null);
  await no('Ola', 'biz.photos.setLook', look({ cut: await world.photo('Ola', 'venue') }), 'invalid: cut.ref unknown');

  assert.equal((await ask('Ola', 'biz.venue.get', { venueId: okno })).hueChosen, false);
  const chosen = await ask('Ola', 'biz.venue.update', { venueId: okno, patch: { hue: 210, links: { googleProfile: 'https://maps.app.goo.gl/proba' } } });
  assert.deepEqual([chosen.hue, chosen.hueChosen, chosen.links.googleProfile], [210, true, 'https://maps.app.goo.gl/proba']);
  await no('Ola', 'biz.venue.update', { venueId: okno, patch: { hue: 360 } }, 'invalid: hue too_big');
  await no('Ola', 'biz.venue.update', { venueId: okno, patch: { hue: 1.5 } }, 'invalid: hue format');
  await no('Ola', 'biz.venue.update', { venueId: okno, patch: { links: { googleProfile: 'https://example.com/proba' } } }, 'invalid: links.googleProfile format');

  assert.deepEqual((await ask(null, 'venues.cards', {})).cards, [], 'a draft has no visiting card');
  const zamkniete = await open('Ela', 'Zamknięte', '+48 600 100 201');
  const nieme = await open('Ela', 'Nieme', null);
  for (const [who, id] of [['Ola', okno], ['Ela', zamkniete], ['Ela', nieme]]) {
    if (id !== okno) await ask(who, 'biz.photos.add', { venueId: id, photo: await world.photo(who, 'venue') });
    await ask(who, 'biz.venues.submit', { venueId: id, termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'To mój lokal.', document: (await world.photo(who, 'document')).ref });
  }
  for (const { id } of (await ask('Ania', 'admin.queue.list', { kinds: ['venue'] })).items) await ask('Ania', 'admin.queue.decide', { itemId: id, approve: true });
  const { cards } = await ask('Basia', 'venues.cards', { near: { lat: 50.06, lng: 19.94 } });
  assert.deepEqual(cards.map((card) => card.name), ['Okno', 'Zamknięte'], 'open first; without any contact there is no card');
  assert.ok(cards[0].updatedAt && cards[0].distanceM > 1000);
  await ask('Ela', 'biz.venue.update', { venueId: nieme, patch: { email: 'czesc@nieme.example' } });
  assert.equal((await ask(null, 'venues.cards', {})).cards.length, 2, 'an e-mail for the team only is no contact');
  await ask('Ela', 'biz.venue.update', { venueId: nieme, patch: { emailPublic: true } });
  const three = (await ask(null, 'venues.cards', {})).cards;
  assert.equal(three.find((card) => card.id === nieme).email, 'czesc@nieme.example');
  assert.deepEqual((await ask(null, 'venues.cards', {})).cards.map(({ id }) => id), three.map(({ id }) => id), 'the same order for everybody');
  assert.equal((await ask(null, 'venues.cards', { limit: 1 })).cards.length, 1);
  await no(null, 'venues.cards', { limit: 31 }, 'invalid: limit too_big');
  await no(null, 'venues.cards', { near: { lat: 99, lng: 0 } }, 'invalid: near format');
  await ask('Basia', 'venues.get', { venueId: okno });
  return { steps };
}

/** Which of two open venues comes first is a draw from their random ids. */
const inOrder = ({ method, args, value }) => plain(method === 'venues.cards' && !args.limit ? { ...value, cards: value.cards.toSorted((a, b) => a.name.localeCompare(b.name)) } : value);
const MINE = /^(venues\.(cards|get)|biz\.(photos\.|venue\.))/;
/** With one card shown it can be either of the two; the admin of the demo is one from the start. */
const FAIR = /Ania profile\.|\.cards\[0\]\./;

test('photos in windows and visiting cards: the demo and the database answer the same', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 120_000 }, async () => {
  setAhead(START - Date.now());
  let shim;
  try {
    const empty = await demoWorld({ empty: true });
    const demo = await story(empty, (who) => empty.photo(who, 'cut'));
    setAhead(START - Date.now());
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE });
    const real = await liveWorld(shim, { probing: false });
    const live = await story(real, async (who) => {
      const { auth } = await real.phone(who);
      const path = `cut/${crypto.randomUUID()}.webp`;
      const answer = await fetch(`${shim.url}/storage/v1/object/public/${path}`, { method: 'POST', body: 'x', headers: { authorization: `Bearer ${await auth.token()}`, 'content-type': 'image/webp' } });
      assert.equal(answer.status, 200, await answer.text());
      return { ref: `public/${path}`, width: 800, height: 1_000 };
    });
    assert.deepEqual(apart(demo, live), []);
    const wrong = live.steps.flatMap((one, i) => ('value' in one && MINE.test(one.method) ? differences(inOrder(demo.steps[i]), inOrder(one)).map((what) => `${name(one, i)} ${what}`) : []));
    assert.deepEqual(wrong.filter((what) => !FAIR.test(what)), []);
    const check = contractChecker();
    for (const run of [demo, live]) assert.deepEqual(run.steps.flatMap((one, i) => ('value' in one && MINE.test(one.method) ? check(one.method, one.value).map((complaint) => `${name(one, i)} ${complaint}`) : [])), []);
  } finally {
    setAhead(0);
    await shim?.close();
  }
});
