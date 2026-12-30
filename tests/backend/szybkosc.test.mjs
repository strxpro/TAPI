/**
 * A city with a year behind it: 1000 venues, 3000 people, 200 000 taps. The whole evening from `wieczor.mjs` is played
 * in it, and no answer may take longer than a third of a second.
 *
 *   TAPI_BIG=1 npm test -- backend/szybkosc      about a minute; prints the ten slowest
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { METHODS } from '../../src/view/api/contract.ts';
import { hasPostgres, prepareDatabase, startShim } from './shim.mjs';
import { MIGRATIONS, SUPABASE, dateIn, liveWorld, workDay } from './swiaty.mjs';
import { scenario } from './wieczor.mjs';

const DATABASE = `${process.env.TAPI_DB ?? 'tapi_szybkosc'}_miasto`;
const LIMIT_MS = 300;

const CITY = `
create function pg_temp.words(t text) returns jsonb language sql as $$ select jsonb_build_object('pl', t, 'en', t, 'it', '') $$;
create function pg_temp.photo(i integer) returns jsonb language sql as $$
  select jsonb_build_object('id', 'f' || i, 'ref', 'public/venue/aaaaaaaaaaaaaaaaaaaa' || i || '.jpg', 'width', 800, 'height', 1000, 'color', '#445566', 'focal', '{"x":0.5,"y":0.5}'::jsonb) $$;
insert into auth.users (id, email) select ('b0000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'gosc' || i || '@zgodnosc.test' from generate_series(1, 3000) i;
create temp table people as select id, row_number() over (order by id)::integer as i from auth.users;
update public.profiles p set name = 'Gość ' || q.i, terms_version = (select value ->> 'guest' from public.app_config where key = 'terms'), terms_at = now(), offers_consent = q.i % 2 = 0, interests = array['coffee', 'vinyl'], last_seen_at = now()
  from people q where q.id = p.id;
insert into public.venues (id, name, cat, cat_label, slug, kind, address, lat, lng, price_level, moods, week, status, public_since, phone, created_at)
select 'm' || i, (array['Kawiarnia', 'Bar', 'Bistro', 'Cukiernia', 'Galeria'])[1 + i % 5] || ' Numer ' || i, (enum_range(null::public.venue_cat))[1], 'x', 'miejsce-' || i,
       (array['cafe', 'bar', 'restaurant', 'sweets', 'culture'])[1 + i % 5], 'ul. Miejska ' || i, 50.02 + (i % 40) * 0.002, 19.88 + (i / 40) * 0.004, 1 + i % 3,
       array[(array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors'])[1 + i % 6], (array['foodie', 'party', 'calm'])[1 + i % 3]],
       (select jsonb_object_agg(d, jsonb_build_array(jsonb_build_object('open', lpad((7 + i % 5)::text, 2, '0') || ':00', 'close', lpad(((20 + i % 7) % 24)::text, 2, '0') || ':00'))) from generate_series(1, 7) d),
       'verified', now() - interval '1 year', '+48 600 100 200', now() - interval '1 year' from generate_series(1, 1000) i;
insert into public.venue_members (venue_id, user_id, role) select 'm' || i, id, 'owner' from people where i <= 1000;
insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at, month_grosze)
select 'm' || i, case when i % 20 = 0 then 'vip' else 'pro' end, case when i % 3 = 0 then 'trial' else 'paid' end, now() - interval '20 days', now() + make_interval(days => 5 + i % 300), case when i % 3 = 0 then 0 else 9900 end from generate_series(1, 600) i;
insert into public.booking_settings (venue_id, enabled, slot_min, seats, stay_min, max_party, lead_min, auto_confirm_up_to) select 'm' || i, true, 15, 40, 90, 8, 0, 4 from generate_series(1, 600) i;
insert into public.venue_photos (venue_id, photo, pos) select 'm' || i, pg_temp.photo(i * 10 + n), n from generate_series(1, 1000) i, generate_series(1, 5) n;
insert into public.menu_sections (venue_id, name, pos) select 'm' || i, pg_temp.words('Dział ' || n), n from generate_series(1, 1000) i, generate_series(1, 4) n;
insert into public.menu_items (venue_id, section_id, name, price_grosze, pos) select s.venue_id, s.id, pg_temp.words((array['Sernik', 'Espresso', 'Pierogi', 'Lemoniada', 'Zupa dnia'])[1 + n % 5] || ' ' || n), 1500, n from public.menu_sections s, generate_series(1, 10) n;
insert into public.offers (venue_id, title, reward, cost, stock, per_guest, published_at) select 'm' || i, pg_temp.words('Oferta ' || n), '{"type":"gift"}', 100 * n, 500, 1, now() - interval '30 days' from generate_series(1, 1000) i, generate_series(1, 3) n;
insert into public.events (venue_id, starts_at, title_pl, title_en, title_it, title, about, kind, price_grosze) select 'm' || (1 + i % 600), now() + make_interval(hours => i % 1400 - 200), 'W', 'W', 'W', pg_temp.words('Wydarzenie ' || i), pg_temp.words('Opis'), 'music', 0 from generate_series(1, 2000) i;
insert into public.stories (venue_id, photo, text, published_at, expires_at) select 'm' || (1 + i % 600), pg_temp.photo(i), pg_temp.words('Relacja ' || i), now() - interval '2 hours', now() + interval '20 hours' from generate_series(1, 900) i;
insert into public.stands (venue_id, type, code, active) select 'm' || i, 'stand', private.code(8), true from generate_series(1, 1000) i on conflict do nothing;
insert into public.taps (user_id, venue_id, at, first, earned, visit_no, cell)
select p.id, 'm' || (1 + (n * 37 + p.i * 13) % 1000), now() - make_interval(hours => (n * 131 + p.i) % 8700), n % 3 = 0, 50, 1 + n % 4, 'c' || (n % 400) from people p, generate_series(1, 66) n;
insert into public.points_ledger (user_id, at, points, reason, venue_id, tap_id) select t.user_id, t.at, 50, 'visit', t.venue_id, t.id from public.taps t where t.user_id is not null;
insert into public.claims (user_id, offer_id, venue_id, title, terms, reward, cost, token, code, status, created_at, expires_at, ended_at, used_at)
select p.id, o.id, o.venue_id, o.title, '{}', o.reward, 100, private.token(), private.code(6), 'used', now() - make_interval(hours => p.i), now() - make_interval(hours => p.i) + interval '10 minutes', now() - make_interval(hours => p.i), now() - make_interval(hours => p.i)
  from people p join (select x.*, row_number() over (order by x.id)::integer as nr from public.offers x) o on o.nr % 3000 = p.i % 3000 or o.nr = (p.i * 7) % 3000;
insert into public.reviews (venue_id, user_id, stars, text, visited_on, at) select 'm' || (1 + (p.i * 7 + n * 111) % 1000), p.id, 3 + (p.i + n) % 3, 'Bardzo miłe miejsce, wrócę.', current_date - n, now() - make_interval(days => n) from people p, generate_series(1, 7) n on conflict do nothing;
insert into public.bookings (venue_id, user_id, status, date, time, starts_at, ends_at, party, name)
select 'm' || (1 + (p.i * 3 + n) % 600), p.id, 'confirmed', current_date + (n - 5), '18:00', (current_date + (n - 5) + time '17:00') at time zone 'UTC', (current_date + (n - 5) + time '18:30') at time zone 'UTC', 2, 'Gość' from people p, generate_series(1, 5) n;
insert into public.friends (a, b) select least(x.id, y.id), greatest(x.id, y.id) from people x join people y on y.i between x.i + 1 and x.i + 5;
insert into public.saved_venues (user_id, venue_id) select p.id, 'm' || (1 + (p.i * n) % 1000) from people p, generate_series(1, 10) n on conflict do nothing;
insert into public.notifications (user_id, kind, title, body, link, at, visible_at) select p.id, 'booking_confirmed', 'Tytuł', 'Treść', '{"to":"city"}', now() - make_interval(hours => n), now() - make_interval(hours => n) from people p, generate_series(1, 20) n;
analyze;`;

const V = { venueId: 'm20' };
const near = { lat: 50.05, lng: 19.94 };
const READS = [
  ['session.get'], ['inbox.list', {}], ['venues.list', {}], ['venues.list', { near, sort: 'near', limit: 50 }], ['venues.list', { q: 'numer 7', openNow: true, hasOffer: true, takesBookings: true }],
  ['venues.list', { sort: 'rating' }], ['venues.pins'], ['venues.get', { ...V, near }], ['venues.menu', V], ['venues.surprise', { near }], ['events.list', { near }], ['stories.list', { near }], ['saves.list', { near }],
  ['tap.history', {}], ['tap.fog'], ['points.get'], ['points.ledger', {}], ['coupons.list', {}], ['coupons.list', { claimable: true, near, limit: 50 }], ['coupons.mine', {}],
  ['bookings.slots', { ...V, date: dateIn(1), party: 2 }], ['bookings.mine', { when: 'past' }], ['friends.list'], ['friends.ranking', { period: 'all' }], ['rooms.mine'], ['reviews.list', V], ['account.export'],
  ['plans.generate', { date: dateIn(1), from: '10:00', to: '22:00', moods: ['foodie', 'party'], pace: 'fast', budgetGrosze: 20_000, start: near, seed: 3 }],
  ['biz.venues.mine'], ['biz.venues.search', { q: 'numer 7' }], ['biz.today.get', V], ['biz.results.get', { ...V, from: workDay(-364), to: workDay() }], ['biz.bookings.list', { ...V, date: dateIn(0) }],
  ['biz.bookings.days', { ...V, from: dateIn(-30), to: dateIn(30) }], ['biz.offers.list', V], ['biz.reviews.list', V], ['biz.plan.get', V],
];

const ready = process.env.TAPI_BIG && (await hasPostgres());

describe('speed in a big city', { skip: ready ? false : 'only with TAPI_BIG=1' }, () => {
  test(`every method of the evening under ${LIMIT_MS} ms`, async () => {
    await prepareDatabase(DATABASE, [{ sql: SUPABASE }, ...MIGRATIONS, { sql: CITY }]);
    const shim = await startShim({ database: DATABASE });
    try {
      const world = await liveWorld(shim, { probing: false });
      const times = [];
      const timed = async (run) => {
        const started = performance.now();
        try {
          return await run();
        } finally {
          times.at(-1).ms = Math.min(times.at(-1).ms, Math.round(performance.now() - started));
        }
      };
      const phone = async (who) => {
        const api = await world.phone(who);
        return { ...api, call: async (method, args, options) => {
          const time = { ms: Infinity, who: who ?? 'obcy', method };
          times.push(time);
          const answer = await timed(() => api.call(method, args, options));
          // Somebody else may be using the processor: a question that only reads is asked again, the best time counts.
          for (let i = 0; i < 3 && time.ms > LIMIT_MS && METHODS[method].kind === 'read'; i += 1) await timed(() => api.call(method, args, options));
          return answer;
        } };
      };
      const { broken } = await scenario({ ...world, phone });
      // The people of the scenario are new. This one has a year of taps, points for anything, and a venue on VIP.
      const resident = await phone('Gosc20');
      for (const [method, args] of READS) await resident.call(method, args);
      times.sort((a, b) => b.ms - a.ms);
      console.log(times.slice(0, Number(process.env.TAPI_TOP ?? 10)).map(({ ms, who, method }) => `${ms} ms  ${who} ${method}`).join('\n'));
      assert.deepEqual(broken, []);
      assert.deepEqual(times.filter(({ ms }) => ms > LIMIT_MS), []);
    } finally {
      await shim.close();
    }
  });
});
