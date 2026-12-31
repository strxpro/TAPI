import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bench, refusal } from './testing';
import { seedPart } from './seed';
import { TERMS } from '../../config/business';
import type { ListedInput } from '../contract';
import { PACKS } from './seed/packs';
import { VENUES } from './seed/venues';

const BOLOGNA = 'it-bologna';
const packs = (storage: Map<string, string>): string[] => (JSON.parse(storage.get('demo.state') ?? '{}') as { packs?: string[] }).packs ?? [];
const all = { limit: 50 } as const;

describe('the places of another town', () => {
  test('a phone in Kraków does not read them, one that goes there finds everything in euro and Italian', async () => {
    const b = await bench();
    const { items } = await b.api.call('venues.list', all);
    assert.ok(items.length <= VENUES.length && items.every(({ town }) => town?.id === 'pl-krakow'));
    assert.deepEqual(packs(b.storage), []);

    const now = await b.api.call('towns.get', { town: BOLOGNA });
    assert.deepEqual([now.town.name.pl, now.venues, now.events > 0, now.nearest.length], ['Bolonia', 10, true, 0]);
    const there = await b.api.call('venues.list', { ...all, town: BOLOGNA });
    assert.equal(there.items.length, 10);
    assert.ok(there.items.every(({ town }) => town?.id === BOLOGNA && town.country === 'IT'));
    assert.equal((await b.api.call('venues.pins', { town: BOLOGNA })).length, 10);
    const events = await b.api.call('events.list', { ...all, town: BOLOGNA });
    // The walk of today is over.
    assert.equal(events.items.length, 7);
    assert.ok((await b.api.call('stories.list', { town: BOLOGNA })).length > 2);

    const draft = await b.api.call('plans.generate', {
      town: BOLOGNA, date: '2027-03-06', from: '10:00', to: '20:00', people: 2, moods: [], pace: 'normal', budgetGrosze: 6_000, start: null, seed: 7,
    });
    assert.equal(draft.currency, 'EUR');
    assert.ok(draft.stops.length > 2);
    for (const { place: { lat, lng, name } } of draft.stops) assert.ok(Math.abs(lat - 44.49) < 0.1 && Math.abs(lng - 11.34) < 0.1, name.pl);
    // Kraków is as it was.
    const again = await b.api.call('venues.list', { ...all, town: 'pl-krakow' });
    assert.deepEqual([again.items.filter(({ sample }) => sample).length, again.items.filter(({ listed }) => listed).length], [items.length, 9]);
  });

  test('a new place that is neither from our list nor invented stands among the real ones', async () => {
    const b = await bench();
    await b.enter('Hanka');
    const open = [{ open: '10:00', close: '20:00' }];
    const venue = await b.api.call('biz.venues.create', { name: 'Baza Kotów', kind: 'cafe', address: 'Józefa 12', lat: 50.051, lng: 19.945, week: { 1: open, 2: open, 3: open, 4: open, 5: open, 6: open, 7: open } });
    await b.api.call('biz.venues.submit', { venueId: venue.id, termsVersion: TERMS.biz, phone: '600700800', message: 'To ja' });
    const matter = (await b.api.call('admin.queue.list', { kinds: ['venue'] })).items.find((one) => one.kind === 'venue' && one.venue.id === venue.id);
    assert.ok(matter);
    await b.api.call('admin.queue.decide', { itemId: matter.id, approve: true });
    const { items } = await b.api.call('venues.list', { ...all, town: 'pl-krakow' });
    const at = items.findIndex(({ id }) => id === venue.id);
    assert.ok(at >= 0 && items.some(({ listed }) => listed));
    assert.ok(items.slice(0, at).every(({ sample }) => !sample));
  });

  test('a link opens at once, and what was saved there is there after a restart', async () => {
    const b = await bench();
    await b.enter('Ania');
    const venue = await b.api.call('venues.get', { venueId: 'v-fruscio' });
    assert.equal(venue.town?.id, BOLOGNA);
    await b.api.call('saves.set', { type: 'venue', id: 'v-fruscio', saved: true } as never);
    assert.deepEqual(packs(b.storage), ['bologna']);
    await b.restart();
    assert.equal((await b.api.call('venues.get', { venueId: 'v-fruscio' })).saved, true);
    b.set('2027-03-08', '11:00');
    assert.equal((await b.api.call('venues.get', { venueId: 'v-fruscio' })).open.open, true);
    await b.api.demo.reset();
    assert.deepEqual(packs(b.storage), []);
    assert.ok((await b.api.call('venues.list', all)).items.every(({ town }) => town?.id === 'pl-krakow'));
  });

  test('a small town without places shows the nearest ones and keeps the wish to be told', async () => {
    const b = await bench();
    await b.enter('Ania');
    const modena = await b.api.call('towns.get', { town: 'it-modena' });
    assert.deepEqual([modena.venues, modena.wished, modena.nearest[0]?.venue.town?.id], [0, false, BOLOGNA]);
    assert.ok((modena.nearest[0]?.fromM ?? 0) > 30_000);
    await b.api.call('profile.wish', { kind: 'city', value: 'Modena', wanted: true, town: 'it-modena' });
    assert.equal((await b.api.call('towns.get', { town: 'it-modena' })).wished, true);
    await refusal(b.api.call('towns.get', { town: 'it-nowhere' }), 'invalid');
  });

  test('a town nobody named looks at the closest one with places, not at Kraków', async () => {
    const b = await bench();
    for (const [town, closest] of [['pl-debowiec-83', 'pl-skoczow'], ['pl-bielsko-biala', 'pl-'], ['it-sassari', 'it-santa-teresa-gallura'], ['pl-wieliczka', 'pl-krakow']] as const) {
      const { venues, nearest } = await b.api.call('towns.get', { town });
      assert.deepEqual([venues, nearest.length > 0], [0, true], town);
      assert.ok(nearest[0]?.venue.town?.id.startsWith(closest), `${town}: ${nearest[0]?.venue.town?.id}`);
    }
    // Cieszyn and Pszczyna: their own places, or while there are none those of a town nearby.
    for (const town of ['pl-cieszyn', 'pl-pszczyna']) {
      const { venues, nearest } = await b.api.call('towns.get', { town });
      assert.ok(venues || (nearest[0]?.fromM ?? Infinity) < 30_000, `${town}: ${venues} ${nearest[0]?.fromM}`);
    }
  });

  test('a pack knows the links and the stands that lead to it, and nothing else brings it', async () => {
    const b = await bench();
    for (const { names, read } of Object.values(PACKS)) {
      const { venues = [], events = [], stands = [] } = seedPart(await read(), b.now(), '2027-03-05');
      // An invented place is found by its id alone, a real one also by its address.
      const slugs = venues.filter(({ listing }) => listing).map(({ slug }) => slug);
      assert.deepEqual([...names].sort(), [...slugs, ...venues.map(({ id }) => id), ...events.map(({ id }) => id), ...stands.map(({ code }) => code)].sort());
    }
    await refusal(b.api.call('venues.get', { venueId: 'v-nobody' }), 'not_found');
    assert.deepEqual(packs(b.storage), []);
    assert.equal((await b.api.call('tap.preview', { code: 'frsc-e999' })).venue.id, 'v-fruscio');
    assert.deepEqual(packs(b.storage), ['bologna']);
  });

  test('two questions at the same time read them once', async () => {
    const b = await bench();
    const [one, two, three] = await Promise.all([
      b.api.call('venues.get', { venueId: 'v-lume' }), b.api.call('venues.list', { ...all, town: BOLOGNA }), b.api.call('venues.get', { venueId: 'v-gomiti' }),
    ]);
    assert.deepEqual([one.id, two.items.length, three.id], ['v-lume', 10, 'v-gomiti']);
  });
});

describe('real places from our list', () => {
  const town = 'pl-skoczow';

  test('five towns have them, and none pretends to be in TAPI', async () => {
    const b = await bench('2027-03-05', '13:00');
    await b.enter('Ania');
    const items = [];
    for (const [at, count] of [[town, 8], ['pl-cieszyn', 6], ['pl-pszczyna', 6], ['pl-krakow', 9], ['it-santa-teresa-gallura', 10]] as const) {
      const here = (await b.api.call('venues.list', { ...all, town: at })).items.filter(({ listed }) => listed);
      assert.equal(here.length, count, at);
      items.push(...here);
    }
    for (const card of items) {
      assert.ok(card.listed && !card.sample && card.kindName, card.name);
      assert.deepEqual([card.rating, card.offer, card.stories, card.takesBookings, card.sponsored, card.isNew, card.popular], [null, null, 'none', false, false, false, false], card.name);
      const venue = await b.api.call('venues.get', { slug: card.slug });
      assert.ok(venue.listing?.sources.length && venue.listing.checkedOn && venue.photos.length, card.name);
      assert.deepEqual([venue.offers, venue.events, venue.booking, venue.my.canReview], [[], [], null, false]);
      for (const { source, ref } of venue.photos) {
        assert.ok(source?.label.pl && (source.kind === 'render' || source.author), card.name);
        assert.ok(await b.api.media.url(ref));
      }
      // The app opens https only, a link it cannot open would be a dead button.
      for (const link of Object.values(venue.links)) assert.ok(!link || link.startsWith('https://'), `${card.name}: ${link}`);
      if (venue.open.why === 'no_hours') assert.ok(venue.listing.hoursNote, `${card.name}: no hours and no word why`);
      await refusal(b.api.call('reviews.save', { venueId: venue.id, stars: 5, text: '' }), 'not_allowed');
      await refusal(b.api.call('bookings.create', { venueId: venue.id, date: '2027-03-06', time: '18:00', people: 2, name: 'Ania', phone: '+48 600 100 200', note: '' } as never), 'not_allowed');
    }
    const [zamkowa] = (await b.api.call('venues.list', { ...all, town, q: 'pizzeria' })).items;
    assert.deepEqual([zamkowa?.name, zamkowa?.id], ['Zamkowa', 'v-zamkowa']);
    assert.ok(zamkowa?.logo && zamkowa.cover?.cut && zamkowa.open.open);
  });

  test('a day the place says is different, and a break of weeks, close it that day', async () => {
    const b = await bench('2026-12-31', '13:00');
    const open = async (slug: string) => (await b.api.call('venues.get', { slug })).open;
    assert.equal((await open('czeska-po-mojemu')).closesAt, '2026-12-31T16:00:00.000Z');
    assert.equal((await open('zamek-pszczyna')).open, false);
    b.set('2027-01-01', '13:00');
    for (const slug of ['czeska-po-mojemu', 'skansen-pszczyna', 'zamek-pszczyna']) assert.equal((await open(slug)).open, false, slug);
    b.set('2027-01-20', '13:00');
    for (const slug of ['czeska-po-mojemu', 'skansen-pszczyna', 'zamek-pszczyna']) assert.equal((await open(slug)).open, true, slug);
  });

  test('a shop with wine is on the list and the map, and is never picked for anybody', async () => {
    const b = await bench('2027-03-05', '13:00');
    const wine = 'v-kapka-wina-skoczow';
    assert.ok((await b.api.call('venues.list', { ...all, town })).items.some(({ id, alcohol }) => id === wine && alcohol));
    assert.ok((await b.api.call('venues.pins', { town })).some(({ id }) => id === wine));
    assert.ok(!(await b.api.call('venues.cards', { town, limit: 20 })).cards.some(({ id }) => id === wine));
    for (let n = 0; n < 40; n++) assert.notEqual((await b.api.call('venues.surprise', { town, kinds: ['shop'] }))?.id, wine);
  });

  test('saved and followed like any other', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.api.call('saves.set', { type: 'venue', id: 'v-zamkowa', saved: true } as never);
    await b.api.call('follows.set', { venueId: 'v-zamkowa', following: true } as never);
    await b.restart();
    const venue = await b.api.call('venues.get', { venueId: 'v-zamkowa' });
    assert.deepEqual([venue.saved, venue.followed], [true, true]);
  });

  test('waits for a place from the list, and for no other', async () => {
    const b = await bench();
    await b.enter('Ania');
    const [one] = (await b.api.call('profile.wish', { kind: 'venue', value: 'cokolwiek', wanted: true, venueId: 'v-zamkowa' }));
    assert.deepEqual([one?.kind, one?.value, one?.venueId], ['venue', 'Zamkowa', 'v-zamkowa']);
    await b.api.call('profile.wish', { kind: 'venue', value: 'Zamkowa', wanted: true, venueId: 'v-zamkowa' });
    assert.equal((await b.api.call('profile.wishes')).length, 1);
    await refusal(b.api.call('profile.wish', { kind: 'venue', value: 'Gałgan', wanted: true, venueId: 'v-galgan' }), 'not_found');
    await refusal(b.api.call('profile.wish', { kind: 'venue', value: 'x', wanted: true }), 'not_found');
    assert.equal((await b.api.call('profile.wish', { kind: 'venue', value: 'Zamkowa', wanted: false, venueId: 'v-zamkowa' })).length, 0);
  });

  test('„To mój lokal” hands the card over: it stops being from our list, and the voices for it are done', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Nowy');
    await b.api.call('profile.wish', { kind: 'venue', value: 'Zamkowa', wanted: true, venueId: 'v-zamkowa' });
    await b.enter('Bartek');
    await b.api.call('biz.venues.claim', { venueId: 'v-zamkowa', termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'To mój lokal.' });
    // Asking gives nothing yet.
    assert.equal((await b.api.call('venues.get', { venueId: 'v-zamkowa' })).listed, true);
    await refusal(b.api.call('biz.venue.update', { venueId: 'v-zamkowa', patch: { phone: '+48 600 100 200' } }), 'not_allowed');
    await b.enter('Ania');
    const claim = (await b.api.call('admin.queue.list', { kinds: ['venue_claim'] })).items.find((one) => 'venue' in one && one.venue.id === 'v-zamkowa');
    assert.ok(claim);
    await b.api.call('admin.queue.decide', { itemId: claim.id, approve: true });
    b.pass(24 * 3_600_000);
    const venue = await b.api.call('venues.get', { venueId: 'v-zamkowa' });
    assert.deepEqual([venue.listed, venue.listing ?? null], [false, null]);
    await b.enter('Nowy');
    assert.deepEqual(await b.api.call('profile.wishes'), []);
    await refusal(b.api.call('profile.wish', { kind: 'venue', value: 'Zamkowa', wanted: true, venueId: 'v-zamkowa' }), 'not_found');
  });

  test('„Usuń ten lokal” reaches the admin, and the place is gone after a yes', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Nowy');
    await b.api.call('reports.create', { target: 'venue', targetId: 'v-truckbar', reason: 'take_down', email: 'lokal@example.com' });
    await refusal(b.api.call('reports.create', { target: 'event', targetId: 'e-1', reason: 'take_down', email: 'lokal@example.com' }), 'invalid');
    await b.enter('Ania');
    const report = (await b.api.call('admin.queue.list', { kinds: ['report'] })).items.find((one) => one.kind === 'report' && one.report.targetId === 'v-truckbar');
    assert.ok(report);
    await b.api.call('admin.queue.decide', { itemId: report.id, approve: true, reason: 'other', text: 'Na prośbę lokalu.' });
    b.pass(24 * 3_600_000);
    assert.ok(!(await b.api.call('venues.list', { ...all, town })).items.some(({ id }) => id === 'v-truckbar'));
  });

  test('the panel puts a place on the list from a file, and the same file again only moves the date', async () => {
    const { default: file } = await import('../../assets/lokale/skoczow.json');
    const places = file as unknown as ListedInput[];
    const [zamkowa] = places as [ListedInput];
    const b = await bench('2027-03-05', '13:00');
    await b.enter('Ania');
    const fresh = { ...zamkowa, key: 'bar-probny', name: 'Bar próbny', lat: 49.81, lng: 18.8 };
    const { venue } = await b.api.call('admin.venues.saveListed', { place: fresh });
    assert.deepEqual([venue.listed, venue.sample, venue.town?.id], [true, false, town]);
    for (const place of places) await b.api.call('admin.venues.saveListed', { place: { ...place, checkedOn: '2027-03-04' } });
    const { items } = await b.api.call('venues.list', { ...all, town });
    assert.equal(items.length, places.length + 1);
    const again = await b.api.call('venues.get', { venueId: 'v-zamkowa' });
    assert.equal(again.listing?.checkedOn, '2027-03-04');
    assert.ok(again.photos.length > 1 && again.logo, 'a file without pictures takes none away');
    assert.equal((await b.api.call('venues.menu', { venueId: 'v-zamkowa' })).length, zamkowa.menu?.length);
    // A place with a team, and one that was never on the list, are never written over.
    await refusal(b.api.call('admin.venues.saveListed', { place: { ...zamkowa, key: 'zorzyk' } }), 'conflict');
    await b.enter('Nowy');
    await refusal(b.api.call('admin.venues.saveListed', { place: fresh }), 'not_allowed');
  });

  test('nobody hears that TAPI has come to a town because of a place from our list', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.api.call('profile.wish', { kind: 'city', value: 'Skoczów', wanted: true, town });
    b.pass(48 * 3_600_000);
    assert.ok(!(await b.api.call('inbox.list', {})).items.some(({ kind }) => kind === 'town_open'));
    assert.equal((await b.api.call('profile.wishes')).length, 1);
  });
});

describe('święta i miejsca zmyślone', () => {
  const plan = { date: '2027-01-01', from: '12:00', to: '19:00', moods: [], interests: [], pace: 'normal', budgetGrosze: null, start: null, seed: 4 } as const;
  test('Nowy Rok: lokal z listy nie jest „otwarty do 15:00”, tylko prosi o telefon; w sylwestra wieczorem mówi, że jutro święto', async () => {
    const { api } = await bench('2027-01-01', '12:00');
    const { items } = await api.call('venues.list', { town: 'pl-skoczow', limit: 50 });
    assert.ok(items.length > 5);
    for (const { name, open } of items) assert.ok(!open.open && ['holiday', 'no_hours', 'hours', 'exception'].includes(open.why) && open.closesAt === null, `${name}: ${open.why}`);
    assert.ok(items.some(({ open }) => open.why === 'holiday'));
    const pins = await api.call('venues.pins', { town: 'pl-skoczow' });
    assert.deepEqual(pins.map(({ id, why }) => [id, why]).toSorted(), items.map(({ id, open }) => [id, open.why]).toSorted());
    assert.equal((await api.call('venues.list', { town: 'pl-skoczow', openNow: true })).items.length, 0);
    const night = await (await bench('2026-12-31', '23:30')).api.call('venues.list', { town: 'pl-skoczow', limit: 50 });
    assert.ok(night.items.some(({ open }) => open.why === 'eve'));
    assert.ok(night.items.every(({ open }) => !open.opensAt || !open.opensAt.startsWith('2027-01-01')));
    const usual = await (await bench('2027-01-04', '12:00')).api.call('venues.list', { town: 'pl-skoczow', limit: 50 });
    assert.ok(usual.items.some(({ open }) => open.open && open.why === 'hours'));
  });
  test('plan na święto mówi przy lokalu „zadzwoń”, a w Krakowie prawdziwe miejsca idą przed zmyślonymi', async () => {
    const { api } = await bench('2027-01-01', '09:00');
    const day = await api.call('plans.generate', { ...plan, town: 'pl-skoczow' } as never);
    assert.ok(day.stops.some(({ place }) => place.type === 'venue'));
    for (const { place } of day.stops) assert.equal(Boolean(place.holiday), place.type === 'venue', place.name.pl);
    const city = (await api.call('venues.list', { town: 'pl-krakow', limit: 50 })).items.map(({ sample }) => Boolean(sample));
    assert.deepEqual(city, city.toSorted());
    assert.ok(city.includes(false) && city.includes(true));
    const there = await api.call('plans.generate', { ...plan, date: '2027-01-04', town: 'pl-krakow' } as never);
    assert.ok(there.stops.length > 1 && there.stops.every(({ place }) => !place.sample));
  });
});
