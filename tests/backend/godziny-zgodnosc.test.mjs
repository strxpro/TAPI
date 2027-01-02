/**
 * Hours of the places from our list, in the demo and in the database: public holidays of Poland and Italy, and hours that
 * change with the month. The same files go into both, the clock of both walks through the year, and the answers have to be
 * the same. What they should be is written down here as well, so that two equal mistakes do not pass.
 *
 *   npm test -- backend/godziny-zgodnosc
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_godziny_zgodnosc` (TAPI_DB = another word for `tapi`), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isApiError } from '../../src/view/api/contract.ts';
import { placesIn } from '../../src/view/admin/lokale/listed.ts';
import { isDayOff } from '../../src/view/api/holiday.ts';
import { hasHours, openState, weekAhead } from '../../src/view/api/demo/rules/hours.ts';
import { listedCard } from '../../src/view/api/demo/seed/listed.ts';
import { databaseFor, hasPostgres, startShim } from './shim.mjs';
import { GUEST_TERMS, clockedDatabase, demoWorld, differences, jump, liveWorld, plain, setAhead } from './swiaty.mjs';

const DATABASE = databaseFor('godziny-zgodnosc');
const DAY = 86_400_000;
const START = Date.parse('2026-12-31T09:00:00Z');
/** The way of the panel: from the text of the file. */
const read = (town) => placesIn(readFileSync(`src/view/assets/lokale/${town}.json`, 'utf8'));
const PLACES = [...read('cieszyn'), ...read('pszczyna'), ...read('santa-teresa-gallura')];
const KEYS = ['wieza-piastowska', 'zamek-pszczyna', 'skansen-pszczyna', 'torre-longonsardo', 'terrazza-di-dante', 'wodna-wieza', 'brovar-16'];
const FILES = KEYS.map((key) => PLACES.find((place) => place.key === key));
/** As in a file for the panel: the days of this winter and what only our tool knows stay at home. */
const fileOf = ({ days: _, things: __, ...place }) => place;
const italian = ({ lat }) => lat < 45;
const every = (open, close) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => [day, [{ open, close }]]));

/** When, where, what a guest reads: open, why, and the closing or opening hour on the clock of the place. */
const SAID = [
  ['2026-12-31T10:00', 'wieza-piastowska', true, 'hours', '16:00'],
  ['2026-12-31T21:00', 'wieza-piastowska', false, 'eve', null],
  ['2027-01-01T12:00', 'wieza-piastowska', false, 'holiday', null],
  ['2027-01-01T12:00', 'terrazza-di-dante', false, 'holiday', null],
  ['2027-01-06T12:00', 'wieza-piastowska', false, 'holiday', null],
  ['2027-01-06T12:00', 'terrazza-di-dante', false, 'holiday', null],
  ['2027-01-07T12:00', 'wieza-piastowska', true, 'hours', '16:00'],
  ['2027-01-20T11:00', 'zamek-pszczyna', true, 'hours', null],
  ['2027-02-28T17:00', 'wieza-piastowska', false, 'hours', '10:00'],
  ['2027-03-01T16:30', 'wieza-piastowska', true, 'hours', '17:00'],
  ['2027-03-28T12:00', 'wieza-piastowska', false, 'holiday', null],
  ['2027-03-29T12:00', 'skansen-pszczyna', false, 'holiday', null],
  ['2027-04-14T18:30', 'skansen-pszczyna', true, 'hours', '19:00'],
  ['2027-04-14T16:30', 'wieza-piastowska', true, 'hours', '17:00'],
  ['2027-04-14T12:00', 'torre-longonsardo', false, 'no_hours', null],
  ['2027-07-13T12:00', 'zamek-pszczyna', false, 'no_hours', null],
  ['2027-07-14T18:00', 'torre-longonsardo', true, 'hours', '20:30'],
  ['2027-07-14T18:30', 'wieza-piastowska', true, 'hours', '19:00'],
  ['2027-10-13T11:00', 'zamek-pszczyna', false, 'no_hours', null],
  ['2027-11-12T12:00', 'torre-longonsardo', false, 'hours', null],
];
const PLANNED = ['2027-01-06T12:00', '2027-01-07T12:00', '2027-04-14T12:00'];
/** Both countries are an hour ahead in winter and two in summer (28 March to 31 October 2027). */
const at = (local) => Date.parse(`${local}:00${local >= '2027-03-28T03' && local < '2027-10-31T03' ? '+02:00' : '+01:00'}`);
const hourIn = (iso) => iso && new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

async function asked(world, go) {
  await world.phone('Ania');
  await world.makeAdmin('Ania');
  const ania = await world.phone('Ania');
  await ania.call('profile.acceptTerms', { version: GUEST_TERMS, name: 'Ania', age16: true, offersConsent: false, locale: 'pl' });
  const refused = {};
  const tried = async (word, more, place = FILES[0]) => {
    try {
      await ania.call('admin.venues.saveListed', { place: { ...fileOf(place), ...more } });
      refused[word] = 'taken';
    } catch (problem) {
      if (!isApiError(problem)) throw problem;
      refused[word] = { code: problem.code, details: problem.details };
    }
  };
  const season = { from: '03-01', to: '03-31', week: {} };
  const [photo] = FILES[0].photos;
  await tried('a day that is not there', { seasons: [{ ...season, to: '04-31' }] });
  await tried('no first day', { seasons: [{ to: '03-31', week: null }] });
  await tried('a wrong hour', { seasons: [{ ...season, week: { 1: [['10', '12:00']] } }] });
  await tried('a week in words', { seasons: [{ ...season, week: 'zawsze' }] });
  await tried('a picture from a page of somebody else', { photos: [{ ...photo, ref: 'https://example.com/a.jpg' }] });
  await tried('a picture without its author', { photos: [{ ...photo, author: null }] });
  await tried('a photograph of the place without a licence', { photos: [{ ...photo, kind: 'place', license: null }] });
  await tried('the same picture twice', { photos: [photo, photo], menu: [] });
  await tried('a colour in words', { photos: [{ ...photo, color: 'red' }] });
  await tried('a logo that is not a square', { logo: { id: 'znak', ref: 'foto/cieszyn/znak-1.avif', w: 300, h: 200, color: '#ffffff' } });
  await tried('a dish with a picture that is not there', { menu: [{ section: { pl: 'A', en: 'A', it: 'A' }, items: [{ name: { pl: 'B', en: 'B', it: 'B' }, price: 10, photo: 'nie-ma' }] }] });

  const ids = {};
  const first = {};
  for (const place of FILES) {
    const { venue } = await ania.call('admin.venues.saveListed', { place: fileOf(place) });
    ids[place.key] = venue.id;
    const guest = await world.phone(null);
    first[place.key] = { detail: await guest.call('venues.get', { venueId: venue.id }), menu: await guest.call('venues.menu', { venueId: venue.id }) };
    await world.phone('Ania');
  }
  // A file without pictures takes none away, and a picture that does not show the place says so by itself.
  const again = await world.phone('Ania');
  await again.call('admin.venues.saveListed', { place: { ...fileOf(FILES[0]), photos: undefined, dishPhotos: undefined, logo: null, menu: [] } });
  const [own] = FILES[0].photos;
  await again.call('admin.venues.saveListed', { place: { ...fileOf(FILES[6]), photos: [{ ...own, id: 'nastroj', kind: undefined, label: { pl: 'Nasza sala', en: 'Our room', it: 'La nostra sala' } }], dishPhotos: undefined, menu: [] } });
  const guest = await world.phone(null);
  const kept = await guest.call('venues.get', { venueId: ids[FILES[0].key] });
  const mood = await guest.call('venues.get', { venueId: ids[FILES[6].key] });

  const days = [];
  const plans = {};
  for (const moment of [...new Set(SAID.map(([local]) => local))].sort((a, b) => at(a) - at(b))) {
    await go(at(moment));
    const stranger = await world.phone(null);
    const seen = {};
    for (const key of KEYS) seen[key] = await stranger.call('venues.get', { venueId: ids[key] });
    const pins = [];
    const open = [];
    for (const town of ['pl-cieszyn', 'pl-pszczyna', 'it-santa-teresa-gallura']) {
      pins.push(...(await stranger.call('venues.pins', { town })));
      open.push(...(await stranger.call('venues.list', { town, openNow: true })).items.map(({ name }) => name));
    }
    // The planner reads the same hours: an ordinary evening in two parts of the year, and a holiday with „zadzwoń” beside the place.
    if (PLANNED.includes(moment)) {
      const ania = await world.phone('Ania');
      const { stops } = await ania.call('plans.generate', { date: moment.slice(0, 10), from: '16:30', to: '20:30', moods: [], interests: [], pace: 'normal', budgetGrosze: null, start: null, seed: 4, town: 'pl-pszczyna' });
      const noon = (await ania.call('plans.generate', { date: moment.slice(0, 10), from: '12:30', to: '15:30', moods: [], interests: [], pace: 'normal', budgetGrosze: null, start: null, seed: 4, town: 'pl-cieszyn' })).stops;
      // Squares and parks are never shut, so they say nothing about hours.
      const told = (list) => list.filter(({ place }) => place.type !== 'spot').map(({ arrive, leave, place }) => ({ name: place.name.pl, arrive, leave, holiday: place.holiday === true }));
      plans[moment] = { evening: told(stops), noon: told(noon) };
    }
    days.push({ moment, seen, pins: pins.map(({ name, open: is, why }) => ({ name, is, why: why ?? null })).sort((a, b) => a.name.localeCompare(b.name)), open: open.sort() });
  }
  return { refused, first, kept, mood, days, plans };
}

test('holidays and months: the demo and the database say the same', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 170_000 }, async (t) => {
  let shim;
  try {
    setAhead(START - Date.now());
    const demo = await asked(await demoWorld({ empty: true }), async (moment) => setAhead(moment - Date.now()));
    setAhead(START - Date.now());
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE });
    const live = await asked(await liveWorld(shim, { probing: false }), (moment) => jump(shim, moment));

    await t.test('what a guest reads at each of these hours', () => {
      for (const [who, { days }] of Object.entries({ demo, live })) {
        for (const [moment, key, open, why, hour] of SAID) {
          const said = days.find((day) => day.moment === moment).seen[key].open;
          assert.deepEqual([said.open, said.why], [open, why], `${who}: ${key} ${moment}`);
          if (hour) assert.equal(hourIn(said.closesAt ?? said.opensAt), hour, `${who}: ${key} ${moment}`);
          if (why === 'holiday' || why === 'eve' || why === 'no_hours') assert.deepEqual([said.closesAt, said.opensAt], [null, null], `${who}: ${key} ${moment}`);
        }
        const week = (moment, key) => days.find((day) => day.moment === moment).seen[key].week;
        assert.deepEqual(week('2027-01-20T11:00', 'wieza-piastowska'), every('10:00', '16:00'), who);
        assert.deepEqual(week('2027-04-14T16:30', 'wieza-piastowska'), every('10:00', '17:00'), who);
        assert.deepEqual(week('2027-07-14T18:30', 'wieza-piastowska'), every('10:00', '19:00'), who);
        assert.ok(!('seasons' in days[0].seen['wieza-piastowska'].listing), `${who}: the seasons stay on the server`);
      }
    });
    await t.test('the card, the pins and „otwarte teraz” at every moment', () => {
      for (const [i, one] of demo.days.entries()) {
        const other = live.days[i];
        assert.deepEqual(differences(one.pins, other.pins), [], `pins ${one.moment}`);
        assert.deepEqual(one.open, other.open, `open now ${one.moment}`);
        for (const key of KEYS) {
          const pick = ({ open, week, listing, exceptions }) => ({ open, week, listing, exceptions });
          assert.deepEqual(pick(one.seen[key]), pick(other.seen[key]), `${key} ${one.moment}`);
        }
      }
    });
    // Which of two equal places comes first is the luck of its id, and that is another one in each world. Whether it is open is not.
    await t.test('a plan for a holiday, for January and for April', () => {
      for (const [who, { plans }] of Object.entries({ demo, live })) for (const [moment, { evening, noon }] of Object.entries(plans)) {
        const said = `${who} ${moment} ${JSON.stringify({ evening, noon })}`;
        assert.deepEqual(noon.map(({ name }) => name), ['Wieża Piastowska'], said);
        assert.ok([...evening, ...noon].every(({ holiday }) => holiday === moment.includes('01-06')), said);
        // After 16:00 the open-air museum works only from April on.
        assert.equal(evening.some(({ name, leave }) => name === 'Skansen w Pszczynie' && leave <= '19:00'), moment.includes('-04-'), said);
      }
    });
    await t.test('photographs, dishes and the logo from the file', () => {
      assert.deepEqual(live.refused, demo.refused);
      assert.ok(Object.values(demo.refused).every((info) => info !== 'taken' && info.code === 'invalid'), JSON.stringify(demo.refused));
      for (const [who, { first, kept, mood }] of Object.entries({ demo, live })) {
        for (const place of FILES) {
          const { detail, menu } = first[place.key];
          assert.deepEqual(detail.photos.map(({ ref }) => ref), place.photos.map(({ ref }) => ref), `${who}: ${place.key}`);
          for (const [n, { source }] of detail.photos.entries()) {
            assert.equal(source.author, place.photos[n].author);
            assert.equal(source.url, place.photos[n].url);
            assert.equal(source.license, place.photos[n].license ?? undefined);
          }
          assert.equal(detail.logo?.ref, place.logo?.ref, `${who}: logo of ${place.key}`);
          assert.equal(menu.flatMap(({ items }) => items).filter(({ photo }) => photo).length, place.menu.flatMap(({ items }) => items).filter(({ photo }) => photo).length, `${who}: dishes of ${place.key}`);
        }
        assert.deepEqual(kept.photos, first[KEYS[0]].detail.photos, `${who}: the pictures stay`);
        assert.deepEqual(kept.logo, first[KEYS[0]].detail.logo, `${who}: the logo stays`);
        assert.deepEqual(mood.photos.map(({ source }) => source.label.pl), ['zdjęcie poglądowe'], who);
      }
      for (const key of KEYS) {
        const pick = ({ detail, menu }) => plain({ photos: detail.photos, logo: detail.logo, menu });
        assert.deepEqual(differences(pick(demo.first[key]), pick(live.first[key])), [], key);
      }
    });
    await t.test('days off in both countries for twelve years', async () => {
      const rows = await shim.sql(`select d::date::text as day, private.is_day_off(d::date, 'Europe/Warsaw') as pl, private.is_day_off(d::date, 'Europe/Rome') as it
        from generate_series('2025-01-01'::timestamp, '2036-12-31', interval '1 day') d where private.is_day_off(d::date, 'Europe/Warsaw') or private.is_day_off(d::date, 'Europe/Rome')`);
      const mine = [];
      for (let day = Date.UTC(2025, 0, 1); day <= Date.UTC(2036, 11, 31); day += DAY) {
        const date = new Date(day).toISOString().slice(0, 10);
        if (isDayOff(date, 'PL') || isDayOff(date, 'IT')) mine.push({ day: date, pl: isDayOff(date, 'PL'), it: isDayOff(date, 'IT') });
      }
      assert.deepEqual(rows.map(({ day, pl, it }) => ({ day, pl: pl === 't', it: it === 't' })), mine);
    });
    await t.test('every seventh hour of 2027, straight from the rules', async () => {
      const moments = [];
      for (let ms = Date.parse('2026-12-30T23:20:00Z'); ms < Date.parse('2028-01-08T00:00:00Z'); ms += 7 * 3_600_000) moments.push(new Date(ms).toISOString());
      for (const place of FILES) {
        const { days: _, ...bare } = place;
        const card = listedCard(bare, italian(place) ? 'IT' : 'PL');
        const hours = { ...card, exceptions: [], closedOn: null, timezone: italian(place) ? 'Europe/Rome' : 'Europe/Warsaw' };
        const [{ said, known }] = await shim.sql(`select json_agg(private.open_state(v.id, m::timestamptz) order by i) as said, private.has_hours(v.id) as known
          from public.venues v cross join unnest($2::text[]) with ordinality x(m, i) where v.slug = $1 group by v.id`, [place.key, `{${moments.join(',')}}`]);
        assert.equal(known === 't', hasHours(hours), place.key);
        const answers = typeof said === 'string' ? JSON.parse(said) : said;
        const wrong = moments.flatMap((moment, i) => {
          const mine = openState(hours, Date.parse(moment));
          const same = ['open', 'why'].every((key) => mine[key] === answers[i][key]) && ['closesAt', 'opensAt'].every((key) => (mine[key] && Date.parse(mine[key])) === (answers[i][key] && Date.parse(answers[i][key])));
          return same ? [] : [`${moment} ${JSON.stringify(mine)} ↔ ${JSON.stringify(answers[i])}`];
        });
        assert.deepEqual(wrong.slice(0, 5), [], `${place.key}: ${wrong.length} of ${moments.length}`);
        assert.equal(Object.keys(weekAhead(hours, '2027-02-26')).length, 7);
      }
    });
  } finally {
    setAhead(0);
    await shim?.close();
  }
});
