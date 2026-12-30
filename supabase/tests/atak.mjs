/**
 * Włamywacz z szesnastoma połączeniami naraz: limity prób, ostatni właściciel, kod dla jednej osoby, pełny pokój.
 * Każdy z tych limitów jest dobry, gdy pyta się po kolei. Tu nikt nie pyta po kolei.
 *
 *   npm run test:db -- atak.mjs
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { signToken, startShim } from '../../tests/backend/shim.mjs';

const database = process.argv[2] ?? 'tapi_atak';
// Jeden shim ma 8 połączeń, dwa dają prawdziwe szesnaście.
const shims = [await startShim({ database }), await startShim({ database })];
const sql = (text, values) => shims[0].sql(text, values);
const tag = `at-${randomUUID().slice(0, 6)}`;
const now = () => Math.floor(Date.now() / 1000);
let turn = 0;
let passed = 0;

/** `method`: nazwa z kontraktu albo wprost nazwa funkcji bazy (`edge_…`). */
async function call(who, method, args = {}) {
  const shim = shims[turn++ % shims.length];
  const name = method.startsWith('edge_') ? method : `api_${method.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => `_${letter}`).toLowerCase()}`;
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
  assert.equal(body.code, 'P0001', `${method}: ${JSON.stringify(body)}`);
  return { error: { code: body.message, details: JSON.parse(body.details) } };
}
const together = (n, make) => Promise.all(Array.from({ length: n }, (_, i) => make(i)));
const count = (results, code) => results.filter((one) => (one.error?.code ?? 'ok') === code).length;
function check(label, got, want) {
  assert.deepEqual(got, want, label);
  passed++;
  console.log(`ok  ${label}`);
}
const number = async (text, values) => Number(Object.values((await sql(text, values))[0])[0]);
const limit = (...path) => number(`select private.cfg_int(${path.map((_, i) => `$${i + 1}`).join(', ')})`, path);

async function person() {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1::uuid, $2)', [id, `${id}@test.pl`]);
  await sql(`insert into public.profiles (id, email) values ($1::uuid, $2) on conflict (id) do nothing`, [id, `${id}@test.pl`]);
  await sql(`update public.profiles set name = 'Test', terms_version = private.cfg_text('terms', 'guest'), biz_terms_version = private.cfg_text('terms', 'biz') where id = $1::uuid`, [id]);
  return id;
}
const people = (n) => Promise.all(Array.from({ length: n }, person));
async function venue(name, ...owners) {
  const id = `${tag}-${name}`;
  await sql(`insert into public.venues (id, name, cat, cat_label, kind, slug, status, public_since, lat, lng, address)
    values ($1, $1, 'kawa', 'Kawa', 'cafe', $1, 'verified', now(), 50.06, 19.94, 'Długa 1')`, [id]);
  await sql(`insert into public.plan_periods (venue_id, plan, by, ends_at) values ($1, 'vip', 'paid', now() + interval '1 year')`, [id]);
  for (const owner of owners) await sql(`insert into public.venue_members (venue_id, user_id, role) values ($1, $2::uuid, 'owner')`, [id, owner]);
  return id;
}

try {
  await sql('update public.feature_flags set is_on = true');

  {
    const most = await limit('limits', 'wrongCodesPerHour');
    const who = await person();
    const results = await together(most * 4, (i) => call(who, ['rooms.join', 'friends.accept', 'biz.team.join', 'tap.checkIn'][i % 4], { code: `2222${1000 + i}`.replace(/[01]/g, 'X') }));
    check('zgadywanie kodów ze wszystkich połączeń: tyle prób, ile po kolei', [count(results, 'not_found'), count(results, 'limit')], [most, most * 3]);
  }

  {
    const most = await limit('coupon', 'wrongCodes');
    const owner = await person();
    const v = await venue('kod', owner);
    const results = await together(most * 2, (i) => call(owner, 'biz.redeem.preview', { venueId: v, code: `22222${'23456789'[i % 8]}` }));
    check('zgadywanie kuponów: to samo', [count(results, 'ok'), count(results, 'limit')], [most, most]);
  }

  {
    const [a, b] = await people(2);
    for (let round = 0; round < 6; round++) {
      const v = await venue(`dwoje${round}`, a, b);
      const members = await sql('select id, user_id from public.venue_members where venue_id = $1', [v]);
      const id = (who) => members.find((one) => one.user_id === who).id;
      await Promise.all([
        call(a, 'biz.team.remove', { venueId: v, memberId: id(round % 2 ? a : b) }),
        call(b, round % 3 ? 'biz.team.remove' : 'biz.team.setRole', { venueId: v, memberId: id(round % 2 ? b : a), role: 'staff' }),
      ]);
      assert.equal(await number(`select count(*) from public.venue_members where venue_id = $1 and role = 'owner'`, [v]) >= 1, true, `lokal bez właściciela, runda ${round}`);
    }
    check('dwoje właścicieli odchodzi albo wyrzuca się naraz: ktoś zawsze zostaje', true, true);
  }

  {
    const owner = await person();
    const v = await venue('zespol', owner);
    const { code } = await call(owner, 'biz.team.invite', { venueId: v, role: 'owner' });
    const crowd = await people(10);
    const results = await together(10, (i) => call(crowd[i], 'biz.team.join', { code }));
    check('dziesięć osób z jednym kodem do zespołu: wchodzi jedna', [count(results, 'ok'), await number('select count(*) from public.venue_members where venue_id = $1', [v])], [1, 2]);
  }

  {
    const most = await limit('room', 'members');
    const host = await person();
    const room = await call(host, 'rooms.create', { name: 'Pokój', startsAt: new Date(Date.now() + 3_600_000).toISOString(), onceKey: randomUUID() });
    const { code } = (await sql('select code from public.rooms where id = $1::uuid', [room.id]))[0];
    const crowd = await people(most + 5);
    const results = await together(crowd.length, (i) => call(crowd[i], 'rooms.join', { code }));
    check('tłum do pokoju: tyle osób, ile miejsc', [count(results, 'ok'), count(results, 'full')], [most - 1, 6]);
    const each = await limit('room', 'photosPerPerson');
    const names = Array.from({ length: each * 2 }, () => `room/${randomUUID()}.jpg`);
    for (const name of names) await sql(`insert into storage.objects (bucket_id, name, owner_id) values ('private', $1, $2)`, [name, host]);
    const photo = (name) => ({ ref: `private/${name}`, width: 10, height: 10, color: '#aabbcc', focal: { x: 0.5, y: 0.5 } });
    const sent = await together(names.length, (i) => call(host, 'rooms.addPhoto', { roomId: room.id, photo: photo(names[i]), onceKey: randomUUID() }));
    check('zdjęcia do pokoju naraz: limit na osobę trzyma', [count(sent, 'ok'), count(sent, 'limit')], [each, each]);
  }

  {
    const most = await limit('limits', 'menuScansPerDay');
    const owner = await person();
    const v = await venue('skan', owner);
    const other = await venue('skan2', owner);
    const third = await venue('skan3', owner);
    const name = `menu_scan/${randomUUID()}.jpg`;
    await sql(`insert into storage.objects (bucket_id, name, owner_id) values ('private', $1, $2)`, [name, owner]);
    const scan = (venueId) => call(owner, 'edge_menu_scan_begin', { venueId, photo: `private/${name}` });
    const results = await together(most + 6, () => scan(v));
    check('płatne czytanie karty naraz: limit lokalu', [count(results, 'ok'), count(results, 'limit')], [most, 6]);
    const more = await together(most * 2, (i) => scan(i % 2 ? other : third));
    check('i limit osoby, choćby miała sto lokali', count(more, 'ok'), most);
    const stranger = await person();
    check('obcy nie zacznie skanu cudzym zdjęciem ani w cudzym lokalu', (await call(stranger, 'edge_menu_scan_begin', { venueId: v, photo: `private/${name}` })).error.details.reason, 'role');
  }

  {
    const key = randomUUID();
    const who = await person();
    const plans = await together(12, () => call(who, 'rooms.create', { name: 'Raz', startsAt: new Date(Date.now() + 3_600_000).toISOString(), onceKey: key }));
    check('jeden klucz, dwanaście połączeń: jeden pokój', [new Set(plans.map((one) => one.id)).size, await number('select count(*) from public.room_members where user_id = $1::uuid', [who])], [1, 1]);
    const foreign = await call(await person(), 'rooms.create', { name: 'Mój', startsAt: new Date(Date.now() + 3_600_000).toISOString(), onceKey: key });
    check('cudzy klucz nie oddaje cudzego wyniku', foreign.id === plans[0].id, false);
  }

  {
    const who = await person();
    const results = await together(150, () => call(who, 'saves.set', { type: 'venue', id: `${tag}-kod`, saved: true }));
    check('sto pięćdziesiąt zapisów naraz: sto dwadzieścia na minutę', [count(results, 'ok'), count(results, 'limit')], [120, 30]);
  }
  console.log(`atak, wielu naraz: ${passed} sprawdzeń, wszystkie dobre`);
} finally {
  await Promise.all(shims.map((shim) => shim.close()));
}
