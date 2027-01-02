/**
 * Niespodzianka dnia, wszyscy naraz: dwa telefony jednej osoby dostają to samo, a kuponów nie ma więcej niż sztuk.
 * Baza z migracjami musi już istnieć; test dopisuje własny lokal i osoby (kod `nd-…`), cudzych nie rusza.
 * Dni, północ i zgodność z pokazem sprawdza tests/backend/niespodzianka-zgodnosc.test.mjs.
 *
 *   node supabase/tests/niespodzianka.mjs <baza>
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { signToken, startShim } from '../../tests/backend/shim.mjs';

const database = process.argv[2] ?? 'tapi_w_niespodzianka';
// Jeden shim ma 8 połączeń, dwa dają prawdziwe szesnaście.
const shims = [await startShim({ database }), await startShim({ database })];
const sql = (text, values) => shims[0].sql(text, values);
const tag = `nd-${randomUUID().slice(0, 6)}`;
const now = () => Math.floor(Date.now() / 1000);
let turn = 0;
let passed = 0;

async function call(who, method, args = {}) {
  const shim = shims[turn++ % shims.length];
  const name = `api_${method.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => `_${letter}`).toLowerCase()}`;
  const claims = who ? { sub: who, role: 'authenticated', aud: 'authenticated' } : { role: 'anon' };
  const response = await fetch(`${shim.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: shim.key, 'content-type': 'application/json', authorization: `Bearer ${signToken({ ...claims, iat: now(), exp: now() + 600 })}` },
    body: JSON.stringify({ p: args }),
  });
  const body = await response.json();
  if (response.ok) return body;
  // Wszystko, co nie jest odmową z kontraktu (na przykład 40P01, zakleszczenie), ma być widać.
  assert.equal(body.code, 'P0001', `${method}: ${JSON.stringify(body)}`);
  return { error: { code: body.message, details: JSON.parse(body.details) } };
}
/** Na chwilę nikt nie może dopisać nic do `table`. Kto sprawdza zapas bez blokady, sprawdzi go tu razem z innymi i wyda dwa razy. */
async function together(table, work) {
  const gate = sql(`do $$ begin lock table public.${table} in share row exclusive mode; perform pg_sleep(0.4); end $$`);
  await new Promise((resolve) => setTimeout(resolve, 60));
  const results = await Promise.all(work.map((one) => one()));
  await gate;
  return results;
}
function check(label, got, want) {
  assert.deepEqual(got, want, label);
  passed++;
  console.log(`ok  ${label}`);
}
const number = async (text, values) => Number(Object.values((await sql(text, values))[0])[0]);

const SHARE = `private.roll(private.daily_date() || '|' || id || '|what', 100)`;
/** Osoby, którym dziś należy się kupon (albo właśnie nie). */
async function people(n, luck) {
  const rows = await sql(`select id from (select gen_random_uuid() as id from generate_series(1, 3000)) x where ${luck} limit $1::integer`, [n]);
  assert.equal(rows.length, n);
  for (const { id } of rows) {
    await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1::uuid, $2, '{"full_name":"Test Test"}')`, [id, `${id}@test.pl`]);
    await sql(`update public.profiles set terms_version = private.cfg_text('terms', 'guest') where id = $1::uuid`, [id]);
  }
  return rows.map(({ id }) => id);
}
const LUCKY = `${SHARE} < private.cfg_int('daily', 'offerShare')`;
const open = (who) => call(who, 'daily.open', { town: 'pl-krakow' });

try {
  const v = `${tag}-a`;
  await sql(`insert into public.venues (id, name, cat, cat_label, kind, slug, status, public_since, lat, lng, address, week)
    values ($1, $1, 'kawa', 'Kawa', 'cafe', $1, 'verified', now(), 50.06, 19.94, 'Długa 1', (select jsonb_object_agg(d::text, '[{"open":"00:00","close":"00:00"}]'::jsonb) from generate_series(1, 7) d))`, [v]);
  await sql(`insert into public.plan_periods (venue_id, plan, by, ends_at) values ($1, 'pro', 'paid', now() + interval '1 year')`, [v]);
  const offer = async (stock, daily) => {
    const id = randomUUID();
    await sql(`update public.offers set daily = null where venue_id = $1`, [v]);
    await sql(`insert into public.offers (id, venue_id, title, reward, cost, stock, daily, published_at)
      values ($1::uuid, $2, '{"pl":"Ciastko","en":"Cake","it":"Dolce"}', '{"type":"gift"}', 10, $3::integer, $4::smallint, now())`, [id, v, stock, daily]);
    return id;
  };

  {
    const [who] = await people(1, `${SHARE} >= 50`);
    const results = await together('daily_prizes', Array.from({ length: 10 }, () => () => open(who)));
    check('10 telefonów jednej osoby: dziesięć razy to samo', new Set(results.map((one) => JSON.stringify(one.prize))).size, 1);
    check('i punkty raz', [
      await number('select count(*) from public.daily_prizes where user_id = $1::uuid', [who]),
      await number('select private.balance($1::uuid)', [who]),
    ], [1, results[0].prize.points]);
  }
  {
    const o = await offer(3, 50);
    const guests = await people(10, LUCKY);
    const results = await together('claims', guests.map((who) => () => open(who)));
    const coupons = results.filter(({ prize }) => prize.kind === 'offer');
    check('10 osób po 3 ostatnie sztuki: trzy kupony, reszta dostaje punkty', [coupons.length, results.filter(({ prize }) => prize.kind === 'points' && prize.points > 0).length], [3, 7]);
    check('zapas nie schodzi poniżej zera', [await number(`select count(*) from public.claims where offer_id = $1::uuid and status = 'active'`, [o]), await number('select private.offer_left($1::uuid)', [o])], [3, 0]);
  }
  {
    const o = await offer(null, 2);
    const guests = await people(10, LUCKY);
    const results = await together('claims', guests.map((who) => () => open(who)));
    check('dzienny limit 2, zapas bez limitu: dwa kupony', results.filter(({ prize }) => prize.kind === 'offer').length, 2);
    check('odsłonięte liczą się na dziś', await sql(`select today || ' ' || given || ' ' || used as said from private.daily_out($1::uuid, private.daily_date())`, [o]), [{ said: '2 2 0' }]);
  }
  {
    // Ktoś bierze ostatnią sztukę za punkty, a ktoś w tej samej chwili zdrapuje.
    const o = await offer(5, 50);
    const [scratch, buy] = [await people(6, LUCKY), await people(6, 'true')];
    for (const who of buy) await sql(`insert into public.points_ledger (user_id, points, reason, note) values ($1::uuid, 50, 'adjust', 'test')`, [who]);
    const results = await together('claims', scratch.flatMap((who, i) => [() => open(who), () => call(buy[i], 'coupons.claim', { offerId: o })]));
    const got = results.filter((one) => one.prize?.kind === 'offer' || one.status === 'active').length;
    check('zdrapka i sklep naraz: razem pięć sztuk', [got, await number('select private.offer_left($1::uuid)', [o])], [5, 0]);
  }
  {
    const [who] = await people(1, 'true');
    await sql('update public.profiles set terms_version = null where id = $1::uuid', [who]);
    check('przed regulaminem jeszcze nie', (await open(who)).error, { code: 'not_allowed', details: { reason: 'terms' } });
    const [a, b] = [await call(null, 'daily.open', {}), await call(null, 'daily.open', { town: 'pl-krakow' })];
    check('bez konta wszyscy mają to samo i nic się nie zapisuje', [a.waits, a.prize], [true, b.prize]);
    check('tabela niespodzianek jest zamknięta', (await sql(`select has_table_privilege('authenticated', 'public.daily_prizes', 'select') or has_table_privilege('anon', 'public.daily_prizes', 'select') as open`))[0].open, 'f');
  }
  console.log(`\n${passed} sprawdzeń`);
} finally {
  for (const shim of shims) await shim.close();
}
