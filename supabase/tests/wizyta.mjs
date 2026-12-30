/**
 * Dziesięć telefonów naraz: punkty, kupony i miejsca przy stole nie mogą się rozjechać.
 * Baza z migracjami musi już istnieć; test dopisuje własne lokale i osoby (kod `wm-…`), cudzych nie rusza.
 *
 *   node supabase/tests/wizyta.mjs <baza>
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { signToken, startShim } from '../../tests/backend/shim.mjs';

const database = process.argv[2] ?? 'tapi_w_wizyta';
// Jeden shim ma 8 połączeń, dwa dają prawdziwe szesnaście.
const shims = [await startShim({ database }), await startShim({ database })];
const sql = (text, values) => shims[0].sql(text, values);
const tag = `wm-${randomUUID().slice(0, 6)}`;
const now = () => Math.floor(Date.now() / 1000);
let turn = 0;
let passed = 0;

async function call(who, method, args = {}) {
  const shim = shims[turn++ % shims.length];
  const name = `api_${method.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => `_${letter}`).toLowerCase()}`;
  const response = await fetch(`${shim.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: shim.key, 'content-type': 'application/json',
      authorization: `Bearer ${signToken({ sub: who, role: 'authenticated', aud: 'authenticated', iat: now(), exp: now() + 600 })}`,
    },
    body: JSON.stringify({ p: args }),
  });
  const body = await response.json();
  if (response.ok) return body;
  // Wszystko, co nie jest odmową z kontraktu (na przykład 40P01, zakleszczenie), ma być widać.
  assert.equal(body.code, 'P0001', `${method}: ${JSON.stringify(body)}`);
  return { error: { code: body.message, details: JSON.parse(body.details) } };
}
/**
 * Bramka: na chwilę nikt nie może dopisać nic do `table`, ale czytać i blokować wiersze wolno. Kto sprawdza miejsca
 * albo punkty bez właściwej blokady, sprawdzi je tu razem z innymi i po otwarciu bramki wyda to samo dwa razy.
 */
async function together(table, work) {
  const gate = sql(`do $$ begin lock table public.${table} in share row exclusive mode; perform pg_sleep(0.4); end $$`);
  await new Promise((resolve) => setTimeout(resolve, 60));
  const results = await Promise.all(work.map((one) => one()));
  await gate;
  return results;
}
const times = (n, make) => Array.from({ length: n }, (_, i) => () => make(i));
const codes = (results) => {
  const found = {};
  for (const one of results) found[one.error?.code ?? 'ok'] = (found[one.error?.code ?? 'ok'] ?? 0) + 1;
  return found;
};
function check(label, got, want) {
  assert.deepEqual(got, want, label);
  passed++;
  console.log(`ok  ${label}`);
}

const number = async (text, values) => Number(Object.values((await sql(text, values))[0])[0]);
const balance = (who) => number('select private.balance($1::uuid)', [who]);
const ledger = (who) => number('select coalesce(sum(points), 0) from public.points_ledger where user_id = $1::uuid', [who]);

async function person(points = 0) {
  const id = randomUUID();
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1::uuid, $2, '{"full_name":"Test Test"}')`, [id, `${id}@test.pl`]);
  await sql(`update public.profiles set terms_version = private.cfg_text('terms', 'guest') where id = $1::uuid`, [id]);
  if (points) await sql(`insert into public.points_ledger (user_id, points, reason, note) values ($1::uuid, $2::integer, 'adjust', 'test')`, [id, points]);
  return id;
}
const people = (n, points) => Promise.all(Array.from({ length: n }, () => person(points)));
async function venue(name, seats = 20) {
  const id = `${tag}-${name}`;
  const [{ code }] = await sql('select private.code(8) as code');
  await sql(`insert into public.venues (id, name, cat, cat_label, kind, slug, status, public_since, lat, lng, address, week)
    values ($1, $1, 'kawa', 'Kawa', 'cafe', $1, 'verified', now(), 50.06, 19.94, 'Długa 1', (select jsonb_object_agg(d::text, '[{"open":"00:00","close":"00:00"}]'::jsonb) from generate_series(1, 7) d))`, [id]);
  await sql(`insert into public.plan_periods (venue_id, plan, by, ends_at) values ($1, 'pro', 'paid', now() + interval '1 year')`, [id]);
  await sql(`insert into public.stands (venue_id, type, code) values ($1, 'qr', $2)`, [id, code]);
  await sql(`insert into public.booking_settings (venue_id, enabled, seats, auto_confirm_up_to) values ($1, true, $2::integer, 4)`, [id, seats]);
  return { id, code };
}
async function offer(venueId, cost, stock = null) {
  const id = randomUUID();
  await sql(`insert into public.offers (id, venue_id, title, reward, cost, stock, published_at)
    values ($1::uuid, $2, '{"pl":"Ciastko","en":"Cake","it":"Dolce"}', '{"type":"gift"}', $3::integer, $4::integer, now())`, [id, venueId, cost, stock]);
  return id;
}
const [{ day }] = await sql(`select to_char((now() at time zone 'Europe/Warsaw')::date + 1, 'YYYY-MM-DD') as day`);
const table = (venueId, time, party) => ({ venueId, date: day, time, party, name: 'Test', onceKey: randomUUID() });

try {
  const a = await venue('a');
  const b = await venue('b');

  {
    const who = await person();
    const results = await together('taps', times(10, () => call(who, 'tap.checkIn', { code: a.code, onceKey: randomUUID() })));
    check('10 stuknięć naraz: jedno prawdziwe, reszta to powtórka', [results.filter((one) => one.repeated === false).length, codes(results)], [1, { ok: 10 }]);
    check('i punkty tylko raz', [await balance(who), await number('select count(*) from public.taps where user_id = $1::uuid', [who])], [100, 1]);
  }
  {
    const who = await person();
    const onceKey = randomUUID();
    const results = await together('taps', times(10, () => call(who, 'tap.checkIn', { code: a.code, onceKey })));
    check('10 razy ten sam klucz: dziesięć razy ten sam wynik', new Set(results.map((one) => JSON.stringify(one))).size, 1);
  }
  {
    const who = await person();
    await sql(`insert into public.taps (user_id, venue_id, at, visit_no, cell) select $1::uuid, $2, now() - i * interval '1 hour' - interval '21 hours' * (i > 7)::int, 1, 'x' from generate_series(1, 7) i`, [who, (await venue('c')).id]);
    const results = await together('taps', [() => call(who, 'tap.checkIn', { code: a.code }), () => call(who, 'tap.checkIn', { code: b.code })]);
    check('ósme i dziewiąte stuknięcie naraz w dwóch lokalach: jedno przechodzi', codes(results), { ok: 1, limit: 1 });
  }
  {
    const who = await person(100);
    const offers = await Promise.all(Array.from({ length: 10 }, () => offer(b.id, 100)));
    const results = await together('claims', times(10, (i) => call(who, 'coupons.claim', { offerId: offers[i], onceKey: randomUUID() })));
    check('10 ofert naraz za ostatnie 100 punktów: jeden kupon', codes(results), { ok: 1, conflict: 9 });
    check('stan zero, nie poniżej', [await balance(who), await ledger(who)], [0, 0]);
    const claimId = results.find((one) => !one.error).id;
    const back = await together('claims', [...times(9, () => call(who, 'coupons.cancel', { claimId })), () => sql('select private.expire_claims()')]);
    check('10 oddań naraz: wszystkie widzą oddany', codes(back.slice(0, 9)), { ok: 9 });
    check('punkty wracają raz', [await balance(who), await ledger(who)], [100, 100]);
  }
  {
    const v = await venue('d');
    const offerId = await offer(v.id, 10, 3);
    const guests = await people(10, 50);
    const results = await together('claims', times(10, (i) => call(guests[i], 'coupons.claim', { offerId, onceKey: randomUUID() })));
    check('10 osób po 3 ostatnie sztuki: trzy kupony', codes(results), { ok: 3, full: 7 });
    check('zapłaciły tylko trzy', (await Promise.all(guests.map(balance))).filter((points) => points === 40).length, 3);
    const lucky = results.map((one, i) => ({ one, who: guests[i] })).filter(({ one }) => !one.error);
    await sql(`update public.claims set expires_at = now() - interval '1 second' where offer_id = $1::uuid`, [offerId]);
    const after = await together('claims', [
      ...lucky.flatMap(({ one, who }) => times(3, () => call(who, 'coupons.status', { claimId: one.id }))),
      ...times(3, () => sql('select private.expire_claims()')),
    ]);
    check('wygasły widzi każdy, razem z zegarem', after.slice(0, 9).every((one) => one.status === 'expired' && one.refunded), true);
    check('zwrot i wiadomość raz na kupon', [
      await number(`select count(*) from public.points_ledger l join public.claims c on c.id = l.claim_id where c.offer_id = $1::uuid and l.reason = 'refund'`, [offerId]),
      await number(`select count(*) from public.notifications n where n.kind = 'claim_refunded' and n.user_id in (select user_id from public.claims where offer_id = $1::uuid)`, [offerId]),
      new Set(await Promise.all(guests.map(ledger))).size,
    ], [3, 3, 1]);
  }
  {
    const v = await venue('e', 6);
    const guests = await people(10);
    const results = await together('bookings', times(10, (i) => call(guests[i], 'bookings.create', table(v.id, i % 2 ? '19:00' : '19:30', 2))));
    check('10 par na 6 miejsc: trzy stoliki', codes(results), { ok: 3, full: 7 });
    check('przy stole nigdy więcej niż miejsc', await number(`select sum(party) from public.bookings where venue_id = $1 and status = 'confirmed'`, [v.id]), 6);
  }
  {
    const who = await person();
    const hours = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00', '06:00', '04:00'];
    const results = await together('bookings', times(10, (i) => call(who, 'bookings.create', table(a.id, hours[i], 2))));
    check('10 rezerwacji jednej osoby naraz: trzy, potem limit', codes(results), { ok: 3, limit: 7 });
    const same = await person();
    const twice = await together('bookings', times(10, () => call(same, 'bookings.create', table(b.id, '19:00', 2))));
    check('10 razy ten sam stolik: jeden', codes(twice), { ok: 1, conflict: 9 });
    const bookingId = twice.find((one) => !one.error).id;
    await sql(`insert into public.venue_members (venue_id, user_id, role) values ($1, $2::uuid, 'owner')`, [b.id, await person()]);
    const gone = await together('bookings', times(10, () => call(same, 'bookings.cancel', { bookingId })));
    check('10 odwołań naraz: jedna wiadomość do lokalu', [codes(gone), await number(`select count(*) from public.notifications where kind = 'biz_booking_cancelled' and venue_id = $1`, [b.id])], [{ ok: 10 }, 1]);
  }
  {
    // Gość oddaje, a obsługa potwierdza. Wygrywa jedno z dwojga, nigdy oba.
    const staff = await person();
    const v = await venue('f');
    await sql(`insert into public.venue_members (venue_id, user_id, role) values ($1, $2::uuid, 'staff')`, [v.id, staff]);
    const offerId = await offer(v.id, 10);
    let used = 0;
    for (let round = 0; round < 6; round++) {
      const who = await person(10);
      const claim = await call(who, 'coupons.claim', { offerId });
      const work = [() => call(who, 'coupons.cancel', { claimId: claim.id }), () => call(staff, 'biz.redeem.confirm', { venueId: v.id, claimId: claim.id })];
      await together('claims', round % 2 ? work : work.reverse());
      const [{ status }] = await sql('select status from public.claims where id = $1::uuid', [claim.id]);
      assert.deepEqual([status, await ledger(who)], status === 'used' ? ['used', 0] : ['cancelled', 10]);
      used += status === 'used' ? 1 : 0;
    }
    check(`oddanie i potwierdzenie naraz, 6 rund (potwierdzone: ${used}): punkty zawsze zgodne ze statusem`, true, true);
  }
  {
    // Wszystko naraz, z zegarem. Zakleszczenie (40P01) wywróciłoby `call`.
    const v = await venue('g', 12);
    const offers = await Promise.all([offer(v.id, 10, 4), offer(v.id, 20, 4)]);
    const guests = await people(5, 200);
    const work = [];
    for (let i = 0; i < 150; i++) {
      const who = guests[i % 5];
      work.push([
        () => call(who, 'coupons.claim', { offerId: offers[i % 2] }).then((one) => (one.error ? one : call(who, 'coupons.cancel', { claimId: one.id }))),
        () => call(who, 'tap.checkIn', { code: v.code }),
        () => call(who, 'bookings.create', table(v.id, ['12:00', '15:00', '18:00'][i % 3], 2)).then((one) => (one.error ? one : call(who, 'bookings.cancel', { bookingId: one.id }))),
        () => call(who, 'points.get'),
        () => sql('select private.expire_claims()'),
      ][i % 7 % 5]);
    }
    await together('claims', work);
    check('150 pomieszanych wywołań bez zakleszczenia', await number(`select count(*) from public.claims where venue_id = $1 and status = 'active'`, [v.id]), 0);
    check('i każdy ma tyle, ile mówi historia', await Promise.all(guests.map(ledger)), await Promise.all(guests.map(balance)));
    check('nikt nie zapłacił za oddany kupon', new Set((await Promise.all(guests.map(ledger))).map((points) => points % 100)).size, 1);
  }
  console.log(`wizyta, wielu naraz: ${passed} sprawdzeń, wszystkie dobre`);
} finally {
  await Promise.all(shims.map((shim) => shim.close()));
}
