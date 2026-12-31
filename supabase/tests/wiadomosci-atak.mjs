/**
 * „Zostaw wiadomość” w rękach włamywacza i pechowca: cudza rozmowa, cudzy lokal, admin, który zagląda, zamknięta rozmowa
 * próbowana drugi raz, sto listów naraz, i co zostaje w bazie, gdy ktoś skasuje rozmowę albo konto.
 *
 *   node supabase/tests/wiadomosci-atak.mjs <baza>
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { LETTERS, TEXT } from '../../src/view/config/business.ts';
import { codes, times, world } from '../../tests/backend/rozmowy-swiat.mjs';

const { sql, number, call, ask, no, people, venue, rest, together, check, close } = await world(process.argv[2] ?? 'lokal2_a');
const nobody = '00000000-0000-4000-8000-000000000001';
const works = (who, v, role = 'owner') => sql('insert into public.venue_members (venue_id, user_id, role) values ($1, $2::uuid, $3)', [v, who, role]);
const inbox = async (who, kind) => (await ask(who, 'inbox.list', {})).items.filter((one) => one.kind === kind);
/** W ilu tabelach leżą te słowa. */
async function traces(words) {
  const tables = await sql(`select c.relname as name, n.nspname as schema from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and c.relkind = 'r'`);
  const found = [];
  for (const { schema, name } of tables) if (await number(`select count(*) from ${schema}.${name} x where position($1 in x::text) > 0`, [words])) found.push(name);
  return found.sort();
}
/** Każda funkcja, jaką ma telefon, z numerami, które ta osoba mogłaby zdobyć: która oddaje te słowa. */
async function leaks(who, args, words) {
  const methods = await sql(`select p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\\_%' and has_function_privilege('authenticated', p.oid, 'execute')
    and p.proname !~ '_(add|remove|create|update|delete|set|save|send|put|open|seal|leave|publish|unpublish|ask|answer|accept|block|unblock|reply|react|hide|decide|undo|start|cancel|claim|renew|mark|end|close|submit|seen|reset|join|invite|register|verify|transfer|approve|reject|revoke|sign)'`);
  assert.ok(methods.length > 60, `tylko ${methods.length} funkcji`);
  const found = [];
  for (const { name } of methods) {
    if (JSON.stringify(await call(who, name.slice(4), args)).includes(words)) found.push(name.slice(4));
    await rest();
  }
  return found;
}

try {
  await sql('update public.feature_flags set is_on = true');
  const [guest, second, owner, staff, rival, stranger, boss] = await people('Ola Lis', 'Piotr Kot', 'Ewa Szef', 'Jan Lada', 'Karol Obok', 'Zenon Nikt', 'Darek Admin');
  await sql('insert into public.app_admins (user_id) values ($1::uuid)', [boss]);
  const [v, other, empty] = [await venue('Bar Cichy'), await venue('Bar Obok'), await venue('Bar Bez Nikogo')];
  await works(owner, v); await works(staff, v, 'staff'); await works(rival, other);
  const secret = `sekret${randomUUID().slice(0, 8)}`;

  const sent = await ask(guest, 'letters.send', { venueId: v, text: secret });
  check('gość widzi swój list, lokal czyta', [sent.reads, sent.closed, sent.letters.map(({ from, text }) => [from, text]), sent.unread], [true, false, [['guest', secret]], 0]);
  await ask(second, 'letters.send', { venueId: v, text: 'Drugi gość' });
  const [thread] = (await ask(owner, 'biz.letters.list', { venueId: v })).items.filter(({ letters }) => letters[0].text === secret);
  check('zespół zna samo imię, a rozmowa czeka', [thread.guest, thread.waiting, thread.unread, (await ask(staff, 'biz.letters.list', { venueId: v })).items.length], ['Ola', true, 1, 2]);
  check('„Dziś” liczy czekające', (await ask(owner, 'biz.today.get', { venueId: v })).letters, 2);
  check('powiadomienie dostaje cały zespół i nikt poza nim', [(await inbox(owner, 'biz_letter_new')).length, (await inbox(staff, 'biz_letter_new')).length, (await inbox(rival, 'biz_letter_new')).length, (await inbox(boss, 'biz_letter_new')).length], [2, 2, 0, 0]);

  /* ─── kto nie przeczyta ─── */
  const args = { venueId: v, threadId: thread.id, id: thread.id, personId: guest, targetId: thread.letters[0].id, target: 'venue_letter', q: secret };
  for (const [who, name] of [[second, 'drugi gość'], [rival, 'właściciel lokalu obok'], [stranger, 'obcy'], [boss, 'admin TAPI']]) {
    check(`${name}: żadna funkcja nie oddaje tych słów`, await leaks(who, args, secret), []);
  }
  check('drugi gość widzi tylko swoje', (await ask(second, 'letters.get', { venueId: v })).letters.map(({ text }) => text), ['Drugi gość']);
  for (const [who, name] of [[second, 'gość'], [rival, 'lokal obok'], [stranger, 'obcy'], [boss, 'admin']]) {
    check(`${name} nie otworzy skrzynki, nie odpowie, nie zamknie, nie odhaczy`, [
      await no(who, 'biz.letters.list', { venueId: v }), await no(who, 'biz.letters.reply', { venueId: v, threadId: thread.id, text: 'Hej' }),
      await no(who, 'biz.letters.close', { venueId: v, threadId: thread.id, closed: true }), await no(who, 'biz.letters.seen', { venueId: v, threadId: thread.id }),
    ], times(4, () => 'not_allowed: role').map((one) => one()));
  }
  check('numer rozmowy podany przy swoim lokalu', [await no(rival, 'biz.letters.reply', { venueId: other, threadId: thread.id, text: 'Hej' }), await no(rival, 'biz.letters.close', { venueId: other, threadId: thread.id, closed: true }), await no(rival, 'biz.letters.seen', { venueId: other, threadId: thread.id })], ['not_found', 'not_found', 'not_found']);
  check('zmyślony numer', await no(owner, 'biz.letters.reply', { venueId: v, threadId: nobody, text: 'Hej' }), 'not_found');
  const doors = await sql(`select p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '^api_(biz_)?letters_' and has_function_privilege('anon', p.oid, 'execute')`);
  check('bez konta żadna z ośmiu funkcji się nie otworzy', doors, []);
  check('prosto do tabel nie ma wejścia', await number(`select count(*) from unnest(array['anon', 'authenticated']) r, unnest(array['public.letters', 'public.letter_threads']) t, unnest(array['select', 'insert', 'update', 'delete']) p where has_table_privilege(r, t, p)`), 0);

  /* ─── odpowiedź ─── */
  const onceKey = randomUUID();
  await ask(staff, 'biz.letters.reply', { venueId: v, threadId: thread.id, text: 'Zapraszamy!', onceKey });
  await ask(staff, 'biz.letters.reply', { venueId: v, threadId: thread.id, text: 'Zapraszamy!', onceKey });
  const got = await ask(guest, 'letters.get', { venueId: v });
  check('ponowione wysłanie to dalej jedna odpowiedź i jedno powiadomienie', [got.letters.map(({ from }) => from), got.unread, (await inbox(guest, 'letter_reply')).length], [['guest', 'venue'], 1, 1]);
  check('po odpowiedzi nie czeka', (await ask(owner, 'biz.letters.list', { venueId: v, waiting: true })).items.map(({ guest: name }) => name), ['Piotr']);
  await ask(guest, 'letters.seen', { venueId: v });
  check('przeczytana', [(await ask(guest, 'letters.get', { venueId: v })).unread, (await inbox(guest, 'letter_reply'))[0].read], [0, true]);
  await sql('delete from public.venue_members where user_id = $1::uuid', [staff]);
  check('zwolniony nie dostanie nawet zapamiętanej odpowiedzi', [await no(staff, 'biz.letters.reply', { venueId: v, threadId: thread.id, text: 'Zapraszamy!', onceKey }), await no(staff, 'biz.letters.list', { venueId: v })], ['not_allowed: role', 'not_allowed: role']);

  /* ─── czego nie da się wysłać ─── */
  check('złe listy', [
    await no(guest, 'letters.send', { venueId: v, text: '   ' }), await no(guest, 'letters.send', { venueId: v, text: 'x'.repeat(TEXT.letter + 1) }), await no(guest, 'letters.send', { venueId: v, text: { a: 1 } }),
    await no(guest, 'letters.send', { venueId: 'nie-ma', text: 'Hej' }), await no(owner, 'letters.send', { venueId: v, text: 'Hej' }), await no(guest, 'letters.send', { venueId: empty, text: 'Hej' }),
  ], ['invalid: text required', 'invalid: text too_long', 'invalid: text format', 'not_found', 'not_allowed: own_venue', 'not_allowed: off']);
  check('tam, gdzie nikt nie czyta, aplikacja to wie', (await ask(guest, 'letters.get', { venueId: empty })).reads, false);

  await ask(owner, 'biz.letters.close', { venueId: v, threadId: thread.id, closed: true });
  check('zakończona', await no(guest, 'letters.send', { venueId: v, text: 'Jeszcze jedno' }), 'not_allowed: off');
  await ask(guest, 'letters.remove', { venueId: v });
  check('skasowanie nie jest drogą dookoła zakończenia', [await no(guest, 'letters.send', { venueId: v, text: 'Jeszcze jedno' }), await traces(secret)], ['not_allowed: off', []]);

  /* ─── naraz ─── */
  await rest();
  const many = await Promise.all(times(LETTERS.perVenue + 8, (i) => call(second, 'letters.send', { venueId: v, text: `Naraz ${i}` })).map((one) => one()));
  check('sto palców naraz: limit co do jednego', [codes(many).limit, (await ask(second, 'letters.get', { venueId: v })).letters.length], [8, LETTERS.perVenue + 1]);
  check('numery po kolei, bez dziur', await number(`select count(*) from public.letter_threads t where t.user_id = $1::uuid and t.last_no <> (select count(*) from public.letters l where l.thread_id = t.id)`, [second]), 0);

  /* ─── zgłoszenie ─── */
  await rest();
  const rude = `obelga${randomUUID().slice(0, 8)}`;
  await ask(second, 'letters.send', { venueId: v, text: rude });
  const theirs = (await ask(owner, 'biz.letters.list', { venueId: v })).items[0];
  const bad = theirs.letters.at(-1);
  check('swojego listu ani cudzej rozmowy nie zgłosisz', [await no(second, 'reports.create', { target: 'venue_letter', targetId: bad.id, reason: 'offensive' }), await no(rival, 'reports.create', { target: 'venue_letter', targetId: bad.id, reason: 'offensive' })], ['not_found', 'not_found']);
  await ask(owner, 'reports.create', { target: 'venue_letter', targetId: bad.id, reason: 'offensive' });
  const { items } = await ask(boss, 'admin.queue.list', { kind: 'report' });
  const mine = items.find(({ report }) => report?.social === 'venue_letter');
  const seen = JSON.stringify(items);
  check('admin widzi zgłoszony list, a nie całą rozmowę', [Boolean(mine), mine?.report?.target, seen.includes(rude), seen.includes('Naraz'), seen.includes('Drugi gość')], [true, 'room_message', true, false, false]);
  const { decisionId } = await ask(boss, 'admin.queue.decide', { itemId: mine.id, approve: true, reason: 'offensive', text: 'To obraża ludzi, którzy tam pracują.' });
  const both = async () => [await ask(second, 'letters.get', { venueId: v }), (await ask(owner, 'biz.letters.list', { venueId: v })).items[0]].map((side) => JSON.stringify(side).includes(rude));
  check('zdjęty list znika po obu stronach', await both(), [false, false]);
  await ask(boss, 'admin.queue.undo', { decisionId });
  check('cofnięta decyzja oddaje list', await both(), [true, true]);
  await sql('select private.tick()');

  /* ─── konto ─── */
  const words = `slad${randomUUID().slice(0, 8)}`;
  await rest();
  await ask(stranger, 'letters.send', { venueId: v, text: words });
  const last = (await ask(owner, 'biz.letters.list', { venueId: v })).items.find(({ guest: name }) => name === 'Zenon');
  await ask(owner, 'biz.letters.reply', { venueId: v, threadId: last.id, text: 'Jasne', onceKey: randomUUID() });
  check('paczka z danymi ma obie strony', JSON.stringify(await ask(stranger, 'account.export', {})).includes(words), true);
  await ask(stranger, 'account.delete', { confirm: true });
  check('po usunięciu konta nie zostaje ani słowo', await traces(words), []);

  await sql(`update public.letters set at = now() - make_interval(days => $1)`, [LETTERS.keepDays + 1]);
  await sql('select private.tick()');
  check('po roku listy znikają, a zakończona rozmowa dalej jest zakończona', [await number('select count(*) from public.letters'), await number('select count(*) from public.letter_threads'), await no(guest, 'letters.send', { venueId: v, text: 'Hej' })], [0, 1, 'not_allowed: off']);
  check('zegar bez błędów', (await sql(`select (value -> 'errors')::text as errors from public.app_state where key = 'clock'`))[0].errors, '{}');
} finally {
  await close();
}
