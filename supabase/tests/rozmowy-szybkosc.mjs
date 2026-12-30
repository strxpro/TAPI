/**
 * Ktoś, kto ma 200 rozmów i 50 tysięcy wiadomości, i ekipa z kompletem osób: ile czeka na listę, na otwarcie rozmowy
 * i na pytanie „co nowego?”, które otwarta rozmowa powtarza co dwie sekundy.
 *
 *   node supabase/tests/rozmowy-szybkosc.mjs <baza>
 *
 * Liczy się środkowy wynik z siedmiu. Progi są z zapasem na zajętą maszynę: łapią zły plan zapytania, nie milisekundy.
 */
import assert from 'node:assert/strict';
import { TALK } from '../../src/view/config/business.ts';
import { world } from '../../tests/backend/rozmowy-swiat.mjs';

const { sql, number, ask, person, friends, say, rest, check, close } = await world(process.argv[2] ?? 'tapi_w_rozmowy');
const TALKS = 200;
const MESSAGES = 50_000;

async function measure(label, most, work, warm = 2) {
  const taken = [];
  for (let i = 0; i < 7 + warm; i++) {
    const started = performance.now();
    await work(i);
    if (i >= warm) taken.push(performance.now() - started);
  }
  const middle = taken.sort((x, y) => x - y)[3];
  console.log(`    ${label}: ${middle.toFixed(1)} ms (próg ${most})`);
  assert.ok(middle < most, `${label}: ${middle.toFixed(1)} ms, próg ${most} ms`);
}

try {
  const me = await person('Ola Zajęta');
  const crowd = await Promise.all(Array.from({ length: TALKS }, (_, i) => person(`Osoba ${i}`)));
  const list = `{${crowd.join(',')}}`;
  await sql(`insert into public.friends (a, b) select least($1::uuid, x), greatest($1::uuid, x) from unnest($2::uuid[]) x`, [me, list]);
  await friends(...crowd.slice(0, TALK.crewMembers));
  // Wyzwalacze numerują wiadomości pojedynczo; tu wpisujemy gotowy stan jednym ruchem.
  await sql(`do $$
    declare me uuid := '${me}'; crowd uuid[] := '${list}';
    begin
      set local session_replication_role = replica;
      insert into public.rooms (kind, name, theme, pair_a, pair_b) select 'pair', '', 'sky', least(me, x), greatest(me, x) from unnest(crowd[1:${TALKS - 30}]) x;
      insert into public.rooms (kind, code, name, theme) select 'crew', private.room_code(), 'Ekipa ' || i, 'mint' from generate_series(1, 20) i;
      insert into public.rooms (kind, code, name, theme, starts_at, reveal_at) select 'evening', private.room_code(), 'Wieczór ' || i, 'coral', now() + interval '1 hour', now() + interval '1 day' from generate_series(1, 10) i;
      insert into public.room_members (room_id, user_id, owner) select r.id, me, r.kind <> 'pair' from public.rooms r;
      insert into public.room_members (room_id, user_id) select r.id, case r.pair_a when me then r.pair_b else r.pair_a end from public.rooms r where r.kind = 'pair';
      insert into public.room_members (room_id, user_id) select r.id, x from public.rooms r cross join unnest(crowd[1:${TALK.crewMembers - 1}]) x where r.kind = 'crew';
      insert into public.room_members (room_id, user_id) select r.id, x from public.rooms r cross join unnest(crowd[1:10]) x where r.kind = 'evening';
      insert into public.room_messages (room_id, user_id, type, text, at)
        select r.id, case when i % 3 = 0 then me else coalesce(case r.pair_a when me then r.pair_b else r.pair_a end, crowd[1 + i % 10]) end, 'text', 'Wiadomość numer ' || i, now() - (${MESSAGES} - i) * interval '1 minute'
          from generate_series(1, ${MESSAGES}) i join (select id, pair_a, pair_b, row_number() over (order by id) as n from public.rooms) r on r.n = 1 + i % ${TALKS};
      insert into public.talk_reactions (message_id, user_id, key) select m.id, me, 'heart' from public.room_messages m where m.no % 5 = 0;
      update public.room_messages m set change_no = x.n from (select id, row_number() over (partition by room_id order by no) as n from public.room_messages) x where x.id = m.id;
      update public.rooms r set change_no = x.n, talk_no = 1 from (select room_id, max(change_no) as n from public.room_messages group by 1) x where x.room_id = r.id;
      update public.room_members m set read_no = (select max(x.no) from public.room_messages x where x.room_id = m.room_id and x.no % 7 = 0) where m.user_id = me;
    end $$`);
  await sql('analyze');
  check('rozmowy i wiadomości na miejscu', [await number('select count(*) from public.room_members where user_id = $1::uuid', [me]), await number('select count(*) from public.room_messages')], [TALKS, MESSAGES]);

  const crews = await sql(`select id from public.rooms where kind = 'crew'`);
  const talkId = crews[0].id;
  const [other] = await sql(`select m.user_id as id from public.room_members m where m.room_id = $1::uuid and m.user_id <> $2::uuid limit 1`, [talkId, me]);
  await measure('lista 200 rozmów, pierwsza strona', 300, () => ask(me, 'talks.list', {}));
  let cursor;
  await measure('lista, następne strony', 300, async () => { ({ cursor } = await ask(me, 'talks.list', { limit: 50, ...(cursor && { cursor }) })); });
  const start = await ask(me, 'talks.sync', { talkId });
  await measure('„co nowego?” bez zmian', 60, () => ask(me, 'talks.sync', { talkId, since: start.cursor, readTo: start.readTo }));
  await measure('otwarcie rozmowy (30 osób, 30 wiadomości)', 200, () => ask(me, 'talks.sync', { talkId }));
  await measure('starsze wiadomości', 200, () => ask(me, 'talks.messages', { talkId, limit: 50 }));
  await sql(`update public.room_members set seen_at = null`);
  await measure('wysłanie do 30 osób, każdej wpis w skrzynce', 300, () => say(other.id, talkId, 'Cześć wszystkim'));
  await measure('reakcja', 150, (i) => ask(me, 'talks.react', { talkId, messageId: start.messages[0].id, key: i % 2 ? 'fire' : 'heart' }));
  await measure('szczegóły rozmowy', 200, () => ask(me, 'talks.get', { talkId }));
  await rest();

  // Trzydzieści telefonów z otwartą rozmową: tyle samo pytań w dwie sekundy.
  const inside = (await sql('select user_id as id from public.room_members where room_id = $1::uuid', [talkId])).map((one) => one.id);
  const cursors = new Map(await Promise.all(inside.map(async (id) => [id, (await ask(id, 'talks.sync', { talkId })).cursor])));
  await measure('30 telefonów naraz pyta o zmiany', 1_000, async (i) => {
    if (i % 2) await say(me, talkId, `Tura ${i}`);
    await Promise.all(inside.map(async (id) => cursors.set(id, (await ask(id, 'talks.sync', { talkId, since: cursors.get(id) })).cursor)));
  });
  const slow = await sql(`select n.nspname || '.' || c.relname as name from pg_stat_user_tables s join pg_class c on c.oid = s.relid join pg_namespace n on n.oid = c.relnamespace where s.relname = 'room_messages' and s.seq_scan > 40`);
  check('wiadomości czyta się po kluczu, nie całe', slow, []);
  await measure('zegar (co minutę)', 1_500, () => sql('select private.tick()'));
} finally {
  await close();
}
