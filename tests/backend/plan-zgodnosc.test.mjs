/**
 * The planner of the demo (rules/planner.ts) and the one of the database (`private.plan_…`) on the same made-up city: hundreds of random
 * questions, the same answers down to the minute, the metre, the reason and the luck of the seed. And more money is never a cheaper plan.
 *
 *   npm test -- plan-zgodnosc
 *   TAPI_ROUNDS=2000 npm test -- plan-zgodnosc
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_plan_zgodnosc` (TAPI_DB = another word for `tapi`), skips itself without one.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { INTERESTS, PLANNER } from '../../src/view/config/business.ts';
import { checkRequest, cleanRequest, fit, generate, options, swaps } from '../../src/view/api/demo/rules/planner.ts';
import { Check } from '../../src/view/api/demo/context.ts';
import { standingAt } from '../../src/view/api/demo/methods/venues.ts';
import { seed } from '../../src/view/api/demo/seed/index.ts';
import { spotRows } from '../../src/view/api/demo/seed/city.ts';
import { BOLOGNA_SPOTS } from '../../src/view/api/demo/seed/spots-bologna.ts';
import { addDays, dateOf, instant, iso, DAY } from '../../src/view/api/demo/time.ts';
import { loadTowns } from '../../src/view/api/demo/towns.ts';
import { databaseFor, hasPostgres, prepareDatabase, startShim } from './shim.mjs';
import { MIGRATIONS, SUPABASE } from './swiaty.mjs';

const DATABASE = databaseFor('plan-zgodnosc');
const ROUNDS = Number(process.env.TAPI_ROUNDS ?? 60);
/** Questions asked with a small and a big sum, every third one also with something in between. */
const SUMS = Math.max(200, ROUNDS);

/** The same numbers in every run. */
let state = 20_270_306;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const whole = (from, to) => from + Math.floor(random() * (to - from + 1));
const one = (list) => list[whole(0, list.length - 1)];
const some = (list, most) => list.filter(() => random() < most / list.length);
const clock = (hour) => `${String(hour).padStart(2, '0')}:${one(['00', '00', '15', '30'])}`;

const KINDS = ['cafe', 'cafe', 'sweets', 'restaurant', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other'];
const MOODS = ['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors'];
const eats = ({ kind }) => PLANNER.meals.kinds.includes(kind);
const LIKES = Object.keys(INTERESTS);

await loadTowns();
/** Two towns a ride apart and one in another country, with another currency. */
const TOWNS = { 'pl-krakow': [50.055, 19.943], 'pl-wieliczka': [49.987, 20.064], 'it-bologna': [44.494, 11.343] };
const now = Date.now();
const today = dateOf(now);
const start = addDays(today, 5);

function week() {
  const range = one([['08:00', '18:00'], ['10:00', '22:00'], ['12:00', '23:00'], ['18:00', '03:00'], ['21:00', '05:00'], ['00:00', '00:00'], ['17:00', '01:00']]);
  const lunch = random() < 0.15;
  return Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => [day, random() < 0.12 ? [] : lunch ? [{ open: '09:00', close: '13:00' }, { open: '15:00', close: '20:00' }] : [{ open: range[0], close: range[1] }]]));
}
function city() {
  const template = seed(now).venues[0];
  let away = null;
  const place = () => {
    const [lat, lng] = TOWNS[away ?? 'pl-krakow'];
    return !away && random() >= 0.85 ? { lat: 50.04 + random() * 0.05, lng: 19.85 + random() * 0.2 } : { lat: lat + (random() - 0.5) * 0.03, lng: lng + (random() - 0.5) * 0.045 };
  };
  const placed = (row) => ({ ...row, ...standingAt(row) });
  const empty = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
  const venues = Array.from({ length: 190 }, (_, n) => ((away = n < 130 ? null : n < 170 ? 'it-bologna' : 'pl-wieliczka'), placed({
    ...template, id: `pz-${n}`, demo: undefined, name: `Lokal ${n}`, tagline: { pl: '', en: '', it: '' }, kind: one(KINDS), ...place(), district: one(['Kazimierz', 'Podgórze', 'Stare Miasto']), address: `ul. Prosta ${n}`,
    priceLevel: one([null, 1, 1, 2, 2, 3]), moods: some(MOODS, 2), photos: [], week: random() < 0.05 ? empty : week(), closedOn: null, hidden: false, status: 'verified', removedAt: null,
    exceptions: random() < 0.3 ? [{ date: addDays(start, whole(0, 12)), ranges: random() < 0.6 ? [] : [{ open: '11:00', close: '15:00' }] }] : [],
    plan: n % 9 === 0 ? 'pro' : 'base', planBy: n % 9 === 0 ? 'paid' : null, planUntil: n % 9 === 0 ? iso(now + 90 * DAY) : null, booking: { ...template.booking, enabled: n % 9 === 0, hours: null, maxParty: whole(2, 8) },
  })));
  // The list of a museum begins with its ticket; some have no list, and some lines have no price or are off today.
  const menus = venues.filter(({ kind }) => kind === 'culture' || kind === 'cafe').filter(() => random() < 0.7).map(({ id }) => ({
    id, sections: Array.from({ length: whole(1, 2) }, (_, n) => ({ name: { pl: `Dział ${n}`, en: `Part ${n}`, it: `Parte ${n}` }, items: Array.from({ length: whole(0, 3) }, (_, i) => ({ name: { pl: `Bilet ${i}`, en: `Ticket ${i}`, it: `Biglietto ${i}` }, priceGrosze: random() < 0.25 ? null : whole(0, 12) * 450, available: random() < 0.8 })) })),
  }));
  const spots = [
    ...seed(now).spots, ...spotRows(BOLOGNA_SPOTS),
    // The same place under the same name is also among the sights.
    ...[3, 40, 135].map((n) => ({ ...seed(now).spots[0], id: `pz-twin-${n}`, kind: 'museum', name: { pl: `Lokal ${n}`, en: `Venue ${n}`, it: `Locale ${n}` }, ...standingAt(venues[n]), lat: venues[n].lat, lng: venues[n].lng, priceGrosze: 2000, check: [], week: week(), moods: [], interests: [], stayMin: 60 })),
    ...Array.from({ length: 10 }, (_, n) => ((away = n < 6 ? null : 'it-bologna'), placed({
      ...seed(now).spots[0], id: `pz-spot-${n}`, kind: one(['museum', 'park', 'fun']), name: { pl: `Miejsce ${n}`, en: `Place ${n}`, it: `Luogo ${n}` }, ...place(), priceGrosze: whole(0, 5) * 1000,
      check: [], week: week(), moods: some(MOODS, 2), interests: some(LIKES, 2), stayMin: whole(4, 30) * 5,
    }))),
  ];
  const events = Array.from({ length: 60 }, (_, n) => {
    away = n < 45 ? null : 'it-bologna';
    const stage = place();
    const at = instant(addDays(start, whole(-1, 16)), clock(whole(10, 22)));
    return {
      id: `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, venueId: null, kind: one(['music', 'party', 'food', 'art', 'market', 'film', 'workshop', 'other']), cover: null,
      title: { pl: `Wieczór ${n}`, en: `Evening ${n}`, it: `Serata ${n}` }, startsAt: iso(at), endsAt: random() < 0.4 ? null : iso(at + whole(1, 5) * 3_600_000), priceGrosze: whole(0, 6) * 1000,
      town: standingAt(stage).town, place: { name: `Scena ${n}`, address: `Scena ${n}`, ...stage }, cancelled: false, removedAt: null,
    };
  });
  return { venues, menus, spots, events };
}

/** What the rules ask the store for. */
function context(tables) {
  const all = (name) => tables[name] ?? [];
  return { now, at: iso(now), me: null, db: { all: (name) => [...all(name)], get: (name, id) => all(name).find((row) => row.id === id), by: (name, key, value) => all(name).filter((row) => row[key] === value) } };
}

const l10n = (value) => JSON.stringify(value);
async function fill(sql, { venues, menus, spots, events }) {
  await sql(`insert into public.feature_flags (key, is_on) values ('planner', true), ('bookings', true) on conflict (key) do update set is_on = true`);
  await sql(`insert into public.venues (id, name, cat, cat_label, slug, kind, address, district, lat, lng, price_level, moods, week, status, public_since)
    select x ->> 'id', x ->> 'name', (enum_range(null::public.venue_cat))[1], 'x', x ->> 'id', x ->> 'kind', x ->> 'address', x ->> 'district', (x ->> 'lat')::float8, (x ->> 'lng')::float8,
           (x ->> 'priceLevel')::smallint, array(select jsonb_array_elements_text(x -> 'moods')), x -> 'week', 'verified', now() from jsonb_array_elements($1::jsonb) x`, [JSON.stringify(venues)]);
  await sql(`insert into public.venue_exceptions (venue_id, date, ranges)
    select x ->> 'id', (e ->> 'date')::date, e -> 'ranges' from jsonb_array_elements($1::jsonb) x cross join jsonb_array_elements(x -> 'exceptions') e`, [JSON.stringify(venues)]);
  const paid = venues.filter(({ booking }) => booking.enabled);
  await sql(`insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at)
    select x ->> 'id', 'pro', 'paid', now() - interval '1 day', now() + interval '90 days' from jsonb_array_elements($1::jsonb) x`, [JSON.stringify(paid)]);
  await sql(`insert into public.booking_settings (venue_id, enabled, max_party)
    select x ->> 'id', true, (x #>> '{booking,maxParty}')::smallint from jsonb_array_elements($1::jsonb) x on conflict (venue_id) do update set enabled = true, max_party = excluded.max_party`, [JSON.stringify(paid)]);
  for (const { id, sections } of menus) {
    for (const [pos, { name, items }] of sections.entries()) {
      await sql(`with part as (insert into public.menu_sections (venue_id, name, pos) values ($1, $2::jsonb, $3) returning id)
        insert into public.menu_items (venue_id, section_id, name, price_grosze, available, pos)
        select $1, part.id, x.item -> 'name', (x.item ->> 'priceGrosze')::integer, (x.item ->> 'available')::boolean, x.n from part cross join jsonb_array_elements($4::jsonb) with ordinality x(item, n)`,
      [id, l10n(name), pos, JSON.stringify(items)]);
    }
  }
  for (const spot of spots.filter(({ id }) => id.startsWith('pz-'))) {
    await sql(`insert into public.spots (id, pl, slot, kind, name, note, lat, lng, address, district, price_grosze, stay_min, moods, interests, week)
      values ($1, 'x', 'am', $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
    [spot.id, spot.kind, l10n(spot.name), l10n(spot.note), spot.lat, spot.lng, spot.address, spot.district, spot.priceGrosze, spot.stayMin, `{${spot.moods}}`, `{${spot.interests}}`, l10n(spot.week)]);
  }
  for (const event of events) {
    await sql(`insert into public.events (id, title_pl, title_en, title_it, title, kind, starts_at, ends_at, price_grosze, spot)
      values ($1, '', '', '', $2::jsonb, $3, $4, $5, $6, $7::jsonb)`, [event.id, l10n(event.title), event.kind, event.startsAt, event.endsAt, event.priceGrosze, l10n(event.place)]);
  }
}

const ready = await hasPostgres();
describe('the planner says the same in the demo and in the database', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  const world = city();
  const ctx = context(world);
  let shim;
  before(async () => {
    await prepareDatabase(DATABASE, [{ sql: SUPABASE }, ...MIGRATIONS]);
    shim = await startShim({ database: DATABASE });
    await fill(shim.sql, world);
  });
  after(async () => {
    await shim?.close();
  });
  const live = (method, args) => shim.sql(`select public.api_plans_${method}($1::jsonb) as v`, [JSON.stringify(args)]).then(([{ v }]) => (typeof v === 'string' ? JSON.parse(v) : v));
  /** The first few places where two answers part, because a whole trip side by side says nothing to a person. */
  function apart(a, b, path = '') {
    if (a && b && typeof a === 'object' && typeof b === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => apart(a[key], b[key], `${path}.${key}`));
    return a === b ? [] : [`${path}: ${JSON.stringify(a)} ↔ ${JSON.stringify(b)}`];
  }
  const same = (database, demo, message) => assert.deepEqual(apart(bare(database), bare(demo)).slice(0, 12), [], message);
  /** Covers are photos of the bundle in the demo and nothing in the database. */
  const bare = (value) => JSON.parse(JSON.stringify(value, (key, one_) => (key === 'cover' ? null : one_)));

  function question() {
    const town = random() < 0.4 ? undefined : one(Object.keys(TOWNS));
    const from = whole(7, 19);
    const night = random() < 0.2;
    const days = one([undefined, 1, 2, 3, 5, 9]);
    const request = {
      date: addDays(start, whole(0, 4)), from: clock(from), to: night ? clock(whole(0, from - 5)) : clock(whole(from + 1, 23)), moods: some(MOODS, 2), pace: one(['slow', 'normal', 'fast']),
      budgetGrosze: one([null, null, 0, whole(1, 60) * 100, whole(1, 40) * 1000, whole(1, 40) * 1000 * (days ?? 1), 500_000 * (days ?? 1)]), start: random() < 0.3 ? one(Object.values(TOWNS).map(([lat, lng]) => ({ lat: lat + (random() - 0.5) * 0.06, lng: lng + (random() - 0.5) * 0.1 }))) : null, seed: whole(0, 2 ** 31 - 1),
      ...(town && { town }), ...(days && { days }), ...(random() < 0.5 && { who: one(['solo', 'pair', 'crew', 'kids']) }), ...(random() < 0.3 && { people: whole(1, 12) }), interests: some(LIKES, 2),
    };
    if (days > 1 && random() < 0.4) Object.assign(request, night ? { firstFrom: '23:30', lastTo: one(['00:10', '13:30', '22:00']) } : { firstFrom: '15:00', lastTo: '13:30' });
    return request;
  }

  test(`${ROUNDS} random trips: made, one day anew, swapped, added to and moved around`, async () => {
    let stops = 0;
    for (let round = 0; round < ROUNDS; round++) {
      const request = question();
      const say = (what) => `round ${round}, ${what}: ${JSON.stringify(request)}`;
      const check = new Check();
      checkRequest(check, request, now, true);
      assert.deepEqual(check.fields, {}, say('the question is a proper one'));
      const q = cleanRequest(request);
      const draft = generate(ctx, q);
      same(await live('generate', request), draft, say('generate'));
      stops += draft.stops.length;
      const refs = draft.stops.map(({ place: { type, id, day } }) => ({ type, id, day, ...(random() < 0.2 && type !== 'event' && { stayMin: whole(1, 8) * 15 }) }));
      const last = (request.days ?? 1) - 1;
      const day = whole(0, last);
      same(await live('refill', { request, stops: refs, day }), generate(ctx, q, refs, day), say(`refill ${day}`));
      if (refs.length) {
        const index = whole(0, refs.length - 1);
        same(await live('swaps', { request, stops: refs, index }), swaps(ctx, q, refs, index), say(`swaps ${index}`));
      }
      const words = one(['', '', 'kazimierz', 'muzeum', 'lokal 1', 'wieczór', 'coffee', 'targ']);
      const types = one([undefined, undefined, ['spot'], ['venue', 'event']]);
      const index = one([undefined, whole(0, refs.length)]);
      same(await live('options', { request, stops: refs, day, q: words, types, index }), options(ctx, q, refs, day, index, words, types), say(`options ${day} ${index} „${words}” ${types}`));
      // The guest's own order, also a silly one: closed places and late evenings are only marked.
      const mixed = refs.map((ref) => ({ ref, at: random() })).sort((a, b) => (a.ref.day ?? 0) - (b.ref.day ?? 0) || a.at - b.at).map(({ ref }) => ref);
      same(await live('fit', { request, stops: mixed }), fit(ctx, q, mixed), say('fit'));
    }
    assert.ok(stops > ROUNDS * 3, `${stops} stops in ${ROUNDS} plans`);
  });

  test(`${SUMS} random questions, from 50 to 5000 zł: more money is never a cheaper plan, here and there, for a day, a trip and a day anew`, async () => {
    let [dearer, days] = [0, 0];
    for (let round = 0; round < SUMS; round++) {
      const trip = one([undefined, undefined, 2, 3, 4]);
      const { firstFrom, lastTo, days: _, ...rest } = question();
      const asked = { ...rest, ...(trip && { days: trip }) };
      const sums = [5_000, ...(round % 3 ? [] : [whole(51, 499) * 100 * (trip ?? 1)]), 500_000];
      const first = generate(ctx, cleanRequest({ ...asked, budgetGrosze: 20_000 * (trip ?? 1) }));
      const refs = first.stops.map(({ place: { type, id, day } }) => ({ type, id, day }));
      const anew = round % 2 ? whole(0, (trip ?? 1) - 1) : null;
      const spent = [];
      for (const budgetGrosze of sums) {
        const request = { ...asked, budgetGrosze };
        const say = `round ${round}, ${anew === null ? 'generate' : `refill ${anew}`}: ${JSON.stringify(request)}`;
        const mine = anew === null ? generate(ctx, cleanRequest(request)) : generate(ctx, cleanRequest(request), refs, anew);
        same(anew === null ? await live('generate', request) : await live('refill', { request, stops: refs, day: anew }), mine, say);
        assert.ok(mine.costGrosze >= (spent.at(-1) ?? 0), `${say}: ${mine.costGrosze} after ${spent}`);
        spent.push(mine.costGrosze);
      }
      if (trip || anew !== null) continue;
      days++;
      if (spent.at(-1) > spent[0]) {
        dearer++;
        continue;
      }
      // Nearly every price is known in this city. So the same money for 50 and for 5000 zł means: no stop could be anything dearer.
      const q = cleanRequest({ ...asked, budgetGrosze: 500_000 });
      const { stops } = generate(ctx, q);
      const ids = stops.map(({ place: { type, id } }) => ({ type, id }));
      for (const [at, { place, costGrosze }] of stops.entries()) {
        for (const other of options(ctx, q, ids.filter((_, i) => i !== at), 0, at, '', undefined)) {
          if (!((other.costGrosze ?? 0) > (costGrosze ?? 0)) || eats(other.place) !== eats(place)) continue;
          const moved = fit(ctx, q, ids.map((ref, i) => (i === at ? { type: other.place.type, id: other.place.id } : ref)));
          assert.ok(moved.stops.some(({ warning }) => warning), `round ${round}: ${place.id} could be ${other.place.id}, ${JSON.stringify(q)} ${JSON.stringify(stops.map((s) => [s.place.id, s.costGrosze, s.arrive]))}`);
        }
      }
    }
    assert.ok(dearer > days * 0.8, `dearer for a big sum in ${dearer} of ${days} plans`);
  });

  test('the same questions are refused for the same reasons', async () => {
    const good = { date: start, days: 3, from: '10:00', to: '20:00', moods: [], pace: 'normal', budgetGrosze: null, start: null, seed: 1 };
    const wrong = [
      { days: 0 }, { days: 61 }, { days: 1.5 }, { who: 'boss' }, { people: 0 }, { people: 31 }, { interests: ['golf'] }, { firstFrom: '25:00' }, { to: '02:00', firstFrom: '01:00' }, { lastTo: '25:00' },
      { date: addDays(today, -3) }, { date: addDays(today, 400) }, { budgetGrosze: -1 }, { pace: 'zoom' }, { date: 'dziś' }, { town: 'pl-atlantyda' }, { town: 5 },
    ];
    for (const change of wrong) {
      const request = { ...good, ...change };
      const check = new Check();
      checkRequest(check, request, now, true);
      const fields = Object.fromEntries(Object.entries(check.fields).map(([key, reason]) => [key.replace('request.', ''), reason]));
      assert.ok(Object.keys(fields).length, JSON.stringify(change));
      const refusal = await live('generate', request).then(() => null, (error) => error);
      assert.equal(refusal?.message.includes('invalid'), true, JSON.stringify(change));
      assert.deepEqual(JSON.parse(refusal.detail ?? refusal.details), { fields }, JSON.stringify(change));
    }
    // A trip that began yesterday goes on.
    assert.equal((await live('generate', { ...good, date: addDays(today, -1) })).days.length, 3);
  });
});
