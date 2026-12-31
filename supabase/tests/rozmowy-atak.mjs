/**
 * Rozmowy w rękach włamywacza i pechowca: czytać cudze, pisać po wyproszeniu i blokadzie, podszyć się, wybrać zwycięzcę
 * losowania, dzwonić w kółko, wysłać to samo dwa razy, zgubić coś, co ktoś zmienił w tej samej chwili, i zakleszczyć bazę.
 *
 *   node supabase/tests/rozmowy-atak.mjs <baza>
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { TALK, TEXT } from '../../src/view/config/business.ts';
import { signToken } from '../../tests/backend/shim.mjs';
import { codes, text, times, world } from '../../tests/backend/rozmowy-swiat.mjs';

const { sql, number, call, ask, no, person, people, friends, venue, upload, opens, photo, voice, say, pair, crew, rest, together, check, shims, close } = await world(process.argv[2] ?? 'tapi_w_rozmowy');
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString();
const evening = (who) => ask(who, 'rooms.create', { name: 'Wieczór', startsAt: inMinutes(24 * 60) });
const poll = (...options) => ({ type: 'poll', topic: 'own', question: 'Kto prowadzi?', many: false, options: options.map((one) => ({ text: one })) });
const inbox = async (who) => (await ask(who, 'inbox.list', {})).items;
const texts = ({ items }) => items.map(({ content }) => content.text ?? content.info ?? content.type);
/** Nobody has the conversation on the screen any more. */
const away = () => sql('update public.room_members set seen_at = null');
const awake = () => sql(`update public.profiles set talk_night = '{"on":false}'`);
/** As storage-js would ask, with the token of `who`. `[status, body]` */
async function storage(who, method, path, body, headers = {}) {
  const now = Math.floor(Date.now() / 1000);
  const token = signToken({ sub: who, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 600 });
  const response = await fetch(`${shims[0].url}/storage/v1/${path}`, { method, body, headers: { authorization: `Bearer ${token}`, ...headers } });
  return [response.status, await response.text()];
}

try {
  await sql('update public.feature_flags set is_on = true');

  /* ─── po wyproszeniu, wyjściu i blokadzie ─── */
  {
    const [owner, thief, friend] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(owner, thief, friend);
    const { id: talkId } = await crew(owner, [thief, friend]);
    const mine = { talkId, onceKey: randomUUID(), content: poll('Ja', 'Ty') };
    const { id: messageId } = await ask(thief, 'talks.send', mine);
    await ask(owner, 'talks.removePerson', { talkId, personId: thief });
    await ask(friend, 'talks.votePoll', { talkId, messageId, optionIds: ['1'] });
    await ask(friend, 'talks.react', { talkId, messageId, key: 'heart' });
    check('powtórka starej wysyłki nie pokazuje wyproszonemu głosów i reakcji', await no(thief, 'talks.send', mine), 'not_found');
    await rest();
    const doors = [
      ['talks.get', {}], ['talks.messages', {}], ['talks.sync', {}], ['talks.markRead', {}], ['talks.setPrefs', { pinned: true }], ['talks.update', { name: 'Moja' }], ['talks.renewCode', {}],
      ['talks.send', { content: text('Halo') }], ['talks.edit', { messageId, text: 'Halo' }], ['talks.react', { messageId, key: 'heart' }], ['talks.pin', { messageId }], ['talks.pin', { messageId: null }],
      ['talks.votePoll', { messageId, optionIds: ['1'] }], ['talks.closePoll', { messageId }], ['talks.setEta', { messageId, arriveAt: null }], ['talks.addPeople', { personIds: [friend] }], ['talks.removePerson', { personId: friend }],
    ];
    const answers = [];
    for (const [method, args] of doors) answers.push(await no(thief, method, { talkId, ...args }));
    check('po wyproszeniu żadna metoda nie działa i żadna nie mówi, że rozmowa jest', answers, doors.map(() => 'not_found'));
    check('ani stare drogi pokoju', await Promise.all(['rooms.get', 'rooms.messages', 'rooms.photos'].map((method) => no(friend, method, { roomId: talkId }))), ['not_found', 'not_found', 'not_found']);
  }
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const talkId = await pair(a, b);
    const mine = { talkId, onceKey: randomUUID(), content: text('Hej') };
    await ask(b, 'talks.send', mine);
    await ask(a, 'friends.block', { personId: b });
    check('po blokadzie powtórka też nie działa', await no(b, 'talks.send', mine), 'not_found');
  }
  {
    const [host, thief, guest] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(host, thief);
    const room = await evening(host);
    for (const who of [thief, guest]) await ask(who, 'rooms.join', { code: room.code });
    await ask(host, 'rooms.removeMember', { roomId: room.id, personId: thief });
    await say(host, room.id, 'Bez Bartka');
    const { code } = await ask(guest, 'talks.get', { talkId: room.id });
    check('wyproszony z wieczoru nie wraca nowym linkiem od kogoś innego', [code !== room.code, await no(thief, 'rooms.join', { code }), await no(thief, 'rooms.join', { code: room.code })], [true, 'not_found', 'not_found']);
    await ask(host, 'talks.addPeople', { talkId: room.id, personIds: [thief] });
    check('założyciel może go wpuścić z powrotem', (await ask(thief, 'rooms.get', { roomId: room.id })).id, room.id);
  }
  for (const kind of ['crew', 'evening']) {
    const [host, thief] = await people('Ania Lis', 'Bartek Wilk');
    await friends(host, thief);
    const { id, code } = kind === 'crew' ? await crew(host, [thief]) : await evening(host);
    const [join, remove, at] = kind === 'crew' ? ['talks.join', 'talks.removePerson', { talkId: id }] : ['rooms.join', 'rooms.removeMember', { roomId: id }];
    if (kind === 'evening') await ask(thief, join, { code });
    await ask(thief, 'talks.leave', { talkId: id });
    const after = await ask(host, remove, { ...at, personId: thief });
    const again = await ask(host, remove, { ...at, personId: thief });
    check(`${kind === 'crew' ? 'ekipa' : 'wieczór'}: kto wyszedł tuż przed wyproszeniem, nie wraca ani starym, ani nowym linkiem, a powtórka nie zmienia go drugi raz`,
      [after.code !== code, again.code === after.code, await no(thief, join, { code }), await no(thief, join, { code: after.code })], [true, true, 'not_found', 'not_found']);
  }
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const { id: talkId } = await crew(a, [b]);
    await say(a, talkId, 'Stare');
    const { cursor } = await ask(b, 'talks.sync', { talkId });
    await ask(a, 'talks.removePerson', { talkId, personId: b });
    await say(a, talkId, 'Bez niego');
    await ask(a, 'talks.addPeople', { talkId, personIds: [b] });
    await say(a, talkId, 'Nowe');
    const back = await ask(b, 'talks.sync', { talkId, since: cursor });
    check('kursor z poprzedniego pobytu już nie działa: telefon zaczyna od nowa i nie dowiaduje się, co było bez niego', [back.fresh, texts({ items: back.messages })], [true, ['Nowe', 'added']]);
  }
  {
    const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(a, b, c);
    await awake();
    const { id: talkId } = await crew(a, [b]);
    const secret = await say(a, talkId, 'Sekret');
    await ask(a, 'talks.pin', { talkId, messageId: secret.id });
    const eta = await say(a, talkId, { type: 'eta', arriveAt: inMinutes(15) });
    await ask(a, 'talks.addPeople', { talkId, personIds: [c] });
    await say(b, talkId, 'Odpowiadam', { replyTo: secret.id });
    await ask(c, 'talks.markRead', { talkId });
    await away();
    await ask(a, 'talks.setEta', { talkId, messageId: eta.id, arriveAt: null });
    check('nowy w ekipie nie dostaje „Jestem” do wiadomości, której nie widzi, a stary dostaje', [(await inbox(c)).some(({ read }) => !read), (await inbox(b)).some(({ read, body }) => !read && /na miejscu/.test(body))], [false, true]);
    const all = JSON.stringify([await ask(c, 'talks.sync', { talkId }), await ask(c, 'talks.get', { talkId }), await ask(c, 'talks.list', {}), await inbox(c)]);
    check('słów sprzed wejścia nie ma w cytacie, w przypiętej, na liście ani w skrzynce', all.includes('Sekret'), false);
    check('i nie można ich dotknąć', [
      await no(c, 'talks.react', { talkId, messageId: secret.id, key: 'heart' }), await no(c, 'talks.send', { talkId, content: text('Co?'), replyTo: secret.id }), await no(c, 'talks.pin', { talkId, messageId: secret.id }),
      await no(c, 'reports.create', { target: 'room_message', targetId: secret.id, reason: 'spam' }),
    ], ['not_found', 'not_found', 'not_found', 'not_found']);
  }

  /* ─── nie swoje ─── */
  {
    const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(a, b);
    await friends(a, c);
    const [first, second] = [await pair(a, b), await pair(a, c)];
    const { id: messageId } = await say(b, first, poll('Ja', 'Ty'));
    const answers = [];
    for (const [who, talkId] of [[a, second], [c, second], [c, first]]) {
      for (const [method, args] of [['talks.send', { content: text('Halo'), replyTo: messageId }], ['talks.react', { messageId, key: 'heart' }], ['talks.pin', { messageId }], ['talks.votePoll', { messageId, optionIds: ['1'] }], ['talks.closePoll', { messageId }],
        ['talks.edit', { messageId, text: 'Halo' }], ['talks.setEta', { messageId, arriveAt: null }]]) answers.push(await no(who, method, { talkId, ...args }));
      await ask(who, 'talks.removeMessage', { talkId, messageId });
    }
    check('numer wiadomości z innej rozmowy nie otwiera niczego', new Set(answers), new Set(['not_found']));
    check('i „usuń” cudzej nic nie robi', (await ask(b, 'talks.messages', { talkId: first })).items[0].content.type, 'poll');
    const onceKey = randomUUID();
    await friends(b, c);
    const third = await pair(b, c);
    const [secret, other] = [await ask(a, 'talks.send', { talkId: first, onceKey, content: text('Tajne') }), await ask(c, 'talks.send', { talkId: third, onceKey, content: text('Moje') })];
    check('cudzy klucz wysyłki nie oddaje cudzej wiadomości', [other.id !== secret.id, other.content.text], [true, 'Moje']);
  }
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const { id: talkId } = await crew(a, [b]);
    const forged = { author: b, userId: b, no: 1, at: '2020-01-01T00:00:00Z', id: randomUUID(), key: 'x', reactions: [{ personId: b, key: 'heart' }], editedAt: '2020-01-01T00:00:00Z' };
    const said = await say(a, talkId, 'Cześć', forged);
    check('autora, numeru, godziny i reakcji nie da się podać', [said.me, said.author.id, said.id === forged.id, said.no > 1, said.at > '2026', said.reactions, said.editedAt], [true, a, false, true, true, [], null]);
    const results = await Promise.all(times(20, () => call(a, 'talks.send', { talkId, content: { type: 'draw', what: 'venues', pool: [{ id: a }], personIds: [a, b], winner: a } })).map((one) => one()));
    check('zwycięzcy losowania nie da się wpisać: raz wygrywa jeden, raz drugi', [codes(results), new Set(results.map((one) => one.content.draw.winner)).size, results[0].content.draw.pool.length], [{ ok: 20 }, 2, 2]);
    check('ani wejść do losowania dwa razy', [await no(a, 'talks.send', { talkId, content: { type: 'draw', personIds: [a, a, b] } }), await no(a, 'talks.send', { talkId, content: { type: 'draw', personIds: [a, a.toUpperCase(), b] } })], ['invalid: content.personIds format', 'invalid: content.personIds format']);
    await rest();
    const stuffed = await say(b, talkId, { ...poll('Ja', 'Ty'), closedAt: '2020-01-01T00:00:00Z', votes: [{ personId: a, optionIds: ['1'] }], options: [{ id: '9', text: 'Ja', votes: [a], mine: true }, { text: 'Ty' }] });
    check('ankieta przychodzi pusta, otwarta i z naszymi numerami', [stuffed.content.poll.voters, stuffed.content.poll.closedAt, stuffed.content.poll.options.map(({ id, votes }) => [id, votes])], [0, null, [['1', []], ['2', []]]]);
    const eta = await say(a, talkId, { type: 'eta', arriveAt: inMinutes(10), arrivedAt: '2020-01-01T00:00:00Z', moved: true });
    check('„Będę o” nie może udawać, że już jest', [eta.content.eta.arrivedAt, eta.content.eta.moved], [null, false]);
    const point = await say(a, talkId, { type: 'here', point: { lat: 50, lng: 19 }, until: '2090-01-01T00:00:00Z' });
    check('ani punkt, że zostanie na zawsze', Date.parse(point.content.here.until) < Date.now() + 25 * 3_600_000, true);
    check('naszych linii nikt nie napisze sam', [await no(a, 'talks.send', { talkId, content: { type: 'info', info: 'removed' } }), await no(a, 'talks.send', { talkId, content: { type: 'removed' } })], ['invalid: content unknown', 'invalid: content unknown']);
  }
  {
    const ids = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot', 'Darek Ryś');
    await friends(...ids);
    const [a, b] = ids;
    const { id: talkId } = await crew(a, ids.slice(1));
    const { id: messageId } = await say(b, talkId, poll('Ja', 'Ty'));
    const results = await together('talk_votes', times(12, (i) => call(i === 5 ? b : ids[i % 4], i === 5 ? 'talks.closePoll' : 'talks.votePoll', { talkId, messageId, ...(i !== 5 && { optionIds: [i % 2 ? '1' : '2'] }) })));
    const [{ content }] = (await ask(a, 'talks.messages', { talkId, limit: 1 })).items;
    const tally = ({ poll: { options, voters } }) => [voters, options.map(({ votes }) => votes.length)];
    check('głos wrzucony razem z zamknięciem albo się liczy, albo dostaje odmowę: wynik z chwili zamknięcia jest ostateczny', [results[5].content.poll.closedAt !== null, tally(content)], [true, tally(results[5].content)]);
    check('jedna osoba ma jeden głos, ile razy by nie klikała', await number('select count(*) from (select 1 from public.talk_votes where message_id = $1::uuid group by user_id having count(*) > 1) x', [messageId]), 0);
    check('po zamknięciu nikt już nie głosuje', new Set(await Promise.all(ids.map((who) => no(who, 'talks.votePoll', { talkId, messageId, optionIds: ['1'] })))), new Set(['not_allowed: state']));
  }

  /* ─── pliki ─── */
  {
    const [a, b, c, stranger, late] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot', 'Darek Ryś', 'Ewa Sowa');
    await friends(a, b, c);
    await friends(a, late);
    const { id: talkId } = await crew(a, [b, c]);
    const [shot, words, face, unsent] = [await photo(a), await voice(a), await photo(a, 'talk_picture'), await photo(c)];
    check('pliku, którego nikt nie wysłał, nie otworzy nawet osoba z rozmowy', [await opens(b, shot.ref), await opens(b, unsent.ref)], [false, false]);
    const { id: messageId } = await say(a, talkId, { type: 'photo', photo: shot });
    await say(a, talkId, { type: 'voice', voice: words });
    await ask(a, 'talks.update', { talkId, picture: face });
    const refs = [shot.ref, words.ref, face.ref];
    const seenBy = async (who) => { const found = []; for (const ref of refs) found.push(await opens(who, ref)); return found; };
    check('w środku widać, obcemu nie', [await seenBy(b), await seenBy(stranger)], [[true, true, true], [false, false, false]]);
    const path = shot.ref.replace('private/', '');
    const list = async (who) => JSON.parse((await storage(who, 'POST', 'object/list/private', '{"prefix":"talk"}'))[1]).length;
    check('obcy nie zobaczy go też na liście plików ani pod prostym adresem', [await list(stranger), (await storage(stranger, 'GET', `object/authenticated/private/${path}`))[0], await list(b)], [0, 400, 2]);
    check('wysłanego pliku nie podmieni ani autor, ani nikt inny', [await storage(a, 'POST', `object/private/${path}`, 'inne', { 'content-type': 'image/jpeg', 'x-upsert': 'true' }), await storage(b, 'POST', `object/private/${path}`, 'inne', { 'content-type': 'image/jpeg', 'x-upsert': 'true' })].map(([status, why]) => [status, /row-level/.test(why)]), [[400, true], [400, true]]);
    check('cudzy plik, plik już wysłany i zdjęcie zamiast głosówki nie przechodzą', [
      await no(a, 'talks.send', { talkId, content: { type: 'photo', photo: unsent } }), await no(a, 'talks.send', { talkId, content: { type: 'photo', photo: shot } }), await no(c, 'talks.send', { talkId, content: { type: 'voice', voice: { ...words, ref: unsent.ref } } }),
    ], ['invalid: content.photo.ref unknown', 'invalid: content.photo.ref unknown', 'invalid: content.voice.ref unknown']);
    check('nazwa pliku nie wyprowadzi poza katalog, a strona i rysunek nie wejdą', await Promise.all([[`talk/../${randomUUID()}.jpg`, 'image/jpeg'], [`talk/${a}/x.jpg`, 'image/jpeg'], [`talk/${randomUUID()}.html`, 'text/html'], [`talk/${randomUUID()}.svg`, 'image/svg+xml'], [`inne/${randomUUID()}.jpg`, 'image/jpeg']].map(([name, type]) => upload(a, name, type))), [400, 400, 400, 400, 400]);
    await ask(a, 'talks.addPeople', { talkId, personIds: [late] });
    check('kto wszedł później, otworzy zdjęcie ekipy, a wcześniejszych plików nie', await seenBy(late), [false, false, true]);
    await ask(a, 'talks.removePerson', { talkId, personId: b });
    await ask(c, 'friends.block', { personId: a });
    check('wyproszony i ktoś, kto zablokował autora, już nie otworzą', [await seenBy(b), (await seenBy(c)).slice(0, 2)], [[false, false, false], [false, false]]);
    await ask(a, 'talks.removeMessage', { talkId, messageId });
    check('usuniętego nie otworzy nikt, także autor', await opens(a, shot.ref), false);
  }
  {
    const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(a, b);
    await friends(a, c);
    const talks = [await pair(a, b), await pair(a, c)];
    const [shot, words] = [await photo(a), await voice(a)];
    const twice = (content) => together('room_messages', times(6, (i) => call(a, 'talks.send', { talkId: talks[i % 2], onceKey: randomUUID(), content })));
    check('to samo zdjęcie i ta sama głosówka wysłane naraz do dwóch rozmów idą raz', [codes(await twice({ type: 'photo', photo: shot })), codes(await twice({ type: 'voice', voice: words }))], [{ ok: 1, invalid: 5 }, { ok: 1, invalid: 5 }]);
  }

  /* ─── to samo dwa razy ─── */
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const talkId = await pair(a, b);
    const mine = { talkId, onceKey: randomUUID(), content: text('Z piwnicy') };
    const first = await ask(a, 'talks.send', mine);
    await sql('delete from public.once_keys');
    const again = await together('room_messages', times(6, () => call(a, 'talks.send', mine)));
    check('telefon wraca z wiadomością po dobie, gdy baza zapomniała już klucz: nadal jest jedna', [codes(again), new Set(again.map(({ id }) => id)), await number(`select count(*) from public.room_messages where room_id = $1::uuid`, [talkId])], [{ ok: 6 }, new Set([first.id]), 1]);
    const room = await evening(a);
    const old = { roomId: room.id, onceKey: randomUUID(), content: text('Stara droga') };
    const { id } = await ask(a, 'rooms.send', old);
    await sql('delete from public.once_keys');
    check('tak samo stara droga, także gdy druga próba idzie nową', [(await ask(a, 'rooms.send', old)).id, (await ask(a, 'talks.send', { ...old, talkId: room.id })).id], [id, id]);
  }
  {
    const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(a, b, c);
    const { id: talkId } = await crew(a, [b, c]);
    const { id } = await say(b, talkId, 'Brzydkie słowa');
    for (const [who, targetId] of [[a, id], [a, id.toUpperCase()], [a, id.replaceAll('-', '')], [c, id.toUpperCase()]]) await ask(who, 'reports.create', { target: 'room_message', targetId, reason: 'offensive' });
    const cases = await sql(`select c.target_id, (select count(*) from public.reports r where r.case_id = c.id)::integer as people from public.report_cases c where private.to_id(c.target_id) = $1::uuid`, [id]);
    check('ta sama wiadomość zgłoszona innym zapisem numeru to jedna sprawa i dwie osoby', cases.map((one) => ({ ...one, people: Number(one.people) })), [{ target_id: id, people: 2 }]);
  }

  /* ─── męczenie innych ─── */
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    await awake();
    await sql(`insert into public.push_tokens (user_id, token, platform) values ($1::uuid, $2, 'ios')`, [b, `ExponentPushToken[${randomUUID().slice(0, 12)}]`]);
    const { id: talkId } = await crew(a, []);
    const waiting = () => number('select count(*) from public.push_outbox o join public.notifications n on n.id = o.notification_id where n.user_id = $1::uuid', [b]);
    let rang = 0;
    for (let i = 0; i < 8; i++) {
      await ask(a, 'talks.addPeople', { talkId, personIds: [b] });
      rang += await waiting();
      await ask(a, 'talks.removePerson', { talkId, personId: b });
    }
    check('„dodaj i usuń” w kółko dzwoni najwyżej trzy razy', rang, 3);
  }
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const talkId = await pair(a, b);
    const { id: messageId } = await say(a, talkId, 'Hej');
    const lines = (room) => number(`select count(*) from public.room_messages where room_id = $1::uuid and type = 'info'`, [room]);
    for (let i = 0; i < 40; i++) {
      await ask(a, 'talks.pin', { talkId, messageId: i % 2 ? null : messageId });
      await ask(a, 'talks.update', { talkId, theme: i % 2 ? 'rose' : 'coral' });
    }
    check('przypinanie i przemalowywanie w kółko nie zasypie rozmowy, a zmiany się robią', [await lines(talkId) <= TALK.messagesPerMinute, (await ask(b, 'talks.get', { talkId })).theme], [true, 'rose']);
    await rest();
    const places = [await venue('Kawiarnia Pod Wiaduktem'), await venue('Pizzeria Za Rogiem')];
    const room = await evening(a);
    for (let i = 0; i < 50; i++) await ask(a, 'rooms.vote', { roomId: room.id, venueId: places[i % 2] });
    const { items: [last] } = await ask(a, 'talks.messages', { talkId: room.id, limit: 1 });
    check('głosowanie na przemian też nie, a ostatnia linia mówi, na co głos jest teraz', [await lines(room.id) <= TALK.messagesPerMinute, last.content.venue.id], [true, places[1]]);
  }
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const talkId = await pair(a, b);
    await say(a, talkId, 'Hej');
    await ask(a, 'friends.remove', { personId: b });
    await ask(b, 'talks.sync', { talkId, doing: 'typing' });
    check('kto nie może już napisać, nie „pisze”', (await ask(a, 'talks.sync', { talkId })).doing, []);
  }
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    await awake();
    const talkId = await pair(a, b);
    await say(a, talkId, `{name} {room} {text} \u202e${'ż'.repeat(TEXT.message - 40)}`);
    const [{ title, body }] = await inbox(b);
    check('długa wiadomość z naszymi nawiasami w środku: w skrzynce skrót, a nawiasy zostają nawiasami', [title.length < 80, body.length < 200, body.includes('{name} {room} {text}')], [true, true, true]);
    await rest();
    const answers = await Promise.all([null, 0, 'x', [], {}, { type: 'text' }, { type: 'text', text: { a: 1 } }, { type: 'poll', topic: 'own', question: 'Co?', many: 'x', options: [1, 2] }, { type: 'draw', personIds: 'x' }, { type: 'here', point: { lat: 'NaN', lng: 0 } }, { type: 'eta', arriveAt: 'infinity' },
      { type: 'voice', voice: { ref: 'x', seconds: 1e300, wave: {} } }, { type: 'photo', photo: [] }, { type: 'sticker', key: {} }].map((content) => no(a, 'talks.send', { talkId, content })));
    check('śmieci zamiast treści to zawsze odmowa z kontraktu, nigdy błąd bazy', new Set(answers.map((one) => one.split(':')[0])), new Set(['invalid']));
    const odd = [];
    for (const since of ['999999999999999.0.0', '1.999999999.0', '-1.0.0', 'x', 5]) odd.push((await ask(b, 'talks.sync', { talkId, since, readTo: 9e15 })).fresh);
    check('wymyślony kursor zaczyna od nowa, a „przeczytane” nie sięga dalej niż rozmowa', [odd, (await ask(b, 'talks.sync', { talkId })).readTo <= (await ask(a, 'talks.sync', { talkId })).messages[0].no], [[true, true, true, true, true], true]);
  }

  /* ─── skrzynka mówi prawdę ─── */
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    await awake();
    const talkId = await pair(a, b);
    const message = await say(a, talkId, 'Klucz jest pod wycieraczką');
    await ask(b, 'talks.sync', { talkId, readTo: message.no });
    await ask(a, 'talks.edit', { talkId, messageId: message.id, text: 'Zadzwoń' });
    check('po edycji starych słów nie ma też w przeczytanym wpisie', (await inbox(b)).map(({ body, read }) => [body, read]), [['Zadzwoń', true]]);
    const eta = await say(a, talkId, { type: 'eta', arriveAt: inMinutes(15) });
    const { cursor } = await ask(b, 'talks.sync', { talkId, readTo: eta.no });
    await away();
    await ask(a, 'talks.setEta', { talkId, messageId: eta.id, arriveAt: null });
    const [before] = await inbox(b);
    // The first question of a screen that comes back has not measured yet what is on it.
    const changed = await ask(b, 'talks.sync', { talkId, since: cursor });
    await ask(b, 'talks.sync', { talkId, since: changed.cursor, readTo: eta.no });
    check('„Jestem” do przeczytanej wiadomości woła, a po otwarciu rozmowy przestaje', [before.read, (await inbox(b))[0].read], [false, true]);
  }

  /* ─── w tej samej chwili ─── */
  {
    const left = [];
    for (let i = 0; i < 25; i++) {
      const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
      await friends(a, b, c);
      const [group, two] = [(await crew(a, [b, c])).id, await pair(a, b)];
      const content = text('Zdążę?');
      await Promise.all([call(b, 'talks.send', { talkId: group, content }), call(a, 'friends.block', { personId: b }), call(b, 'talks.send', { talkId: group, content }), call(b, 'talks.send', { talkId: two, content })]);
      left.push(await number('select count(*) from public.notifications n join public.room_messages m on m.id = n.message_id where n.user_id = $1::uuid and m.user_id = $2::uuid', [a, b]));
    }
    check('wiadomość wysłana dokładnie w chwili blokady nie zostaje w skrzynce', left.reduce((sum, one) => sum + one), 0);
  }
  {
    let late = 0;
    for (let i = 0; i < 20; i++) {
      const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
      await friends(a, b, c);
      const { id: talkId, code } = await crew(a, [b, c]);
      const content = text('Jeszcze jedno');
      await Promise.all([call(b, 'talks.send', { talkId, content }), call(a, 'talks.removePerson', { talkId, personId: b }), call(b, 'talks.send', { talkId, content }), call(b, 'talks.join', { code }), call(a, 'talks.renewCode', { talkId }), call(b, 'talks.send', { talkId, content })]);
      late += await number(`select count(*) from public.room_messages m where m.room_id = $1::uuid and m.user_id = $2::uuid
        and m.no > (select x.no from public.room_messages x where x.room_id = m.room_id and x.info = 'removed')`, [talkId, b]);
      assert.equal(await no(b, 'talks.get', { talkId }), 'not_found');
    }
    check('po linii „usuwa z ekipy” nie ma już ani jednego słowa tej osoby', late, 0);
  }
  {
    // Konto znika w chwili, gdy ta osoba pisze z drugiego telefonu, a inni czytają, blokują i zmieniają imię.
    for (let i = 0; i < 15; i++) {
      const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
      await friends(a, b, c);
      const [group, two] = [(await crew(a, [b, c])).id, await pair(a, b)];
      const { no: seen, id: messageId } = await say(b, two, 'Hej');
      await say(a, two, 'Hej');
      await say(a, group, 'Hej');
      const content = text('Pa');
      const calls = [
        [a, 'talks.send', { talkId: group, content }], [a, 'account.delete', { confirm: true }], [a, 'talks.react', { talkId: two, messageId, key: 'heart' }], [a, 'talks.setPrefs', { talkId: group, pinned: true }], [b, 'talks.sync', { talkId: two, readTo: seen + 50 }],
        [b, 'talks.sync', { talkId: group, readTo: seen + 50 }], [b, 'talks.send', { talkId: two, content }], [c, 'talks.markRead', { talkId: group }], [c, 'talks.send', { talkId: group, content }], i % 2 ? [b, 'friends.block', { personId: a }] : [c, 'account.delete', { confirm: true }],
        [b, 'profile.update', { name: 'Bartek Nowy' }], [b, 'talks.leave', { talkId: group }],
      ];
      // `call` does not let a deadlock through.
      const results = await Promise.all(calls.map((one) => call(...one)));
      assert.equal(results[1].status, 'deleted');
      assert.equal(await number('select count(*) from public.room_messages where user_id = $1::uuid', [a]) + await number('select count(*) from public.rooms where id = $1::uuid', [two]), 0);
    }
    check('usunięcie konta w środku rozmowy nie zakleszcza nikogo i nic po nim nie zostaje', true, true);
  }
  {
    for (let i = 0; i < 12; i++) {
      const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
      await friends(a, b, c);
      const [one, two, three] = [(await crew(a, [b, c])).id, (await crew(b, [a, c])).id, await pair(a, b)];
      const { no: seen } = await say(a, three, 'Hej');
      await say(b, one, 'Hej');
      const content = text('Hej');
      await Promise.all([
        [a, 'friends.block', { personId: b }], [b, 'friends.block', { personId: a }], [a, 'talks.sync', { talkId: one, readTo: seen + 50 }], [b, 'talks.sync', { talkId: two, readTo: seen + 50 }], [c, 'talks.send', { talkId: one, content }], [c, 'talks.send', { talkId: two, content }],
        [a, 'profile.update', { name: 'Ania Nowa' }], [b, 'talks.leave', { talkId: one }], [a, 'talks.addPeople', { talkId: one, personIds: [c] }], [c, 'profile.update', { name: 'Celina Nowa' }], [b, 'friends.unblock', { personId: a }], [c, 'friends.block', { personId: a }],
      ].map((each) => call(...each)));
    }
    check('dwie blokady naraz, zmiana imienia, wyjście i pisanie nie zakleszczają się', true, true);
  }
  {
    // Czworo zmienia wszystko, co się da, jedna osoba wchodzi i wychodzi, a czytający pyta w kółko od ostatniego kursora.
    const ids = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot', 'Darek Ryś', 'Ewa Sowa');
    await friends(...ids);
    const [a, b, c, d, reader] = ids;
    const { id: talkId } = await crew(a, [b, c, reader]);
    let { cursor, talk, messages } = await ask(reader, 'talks.sync', { talkId });
    const seen = new Map(messages.map((one) => [one.id, one]));
    let working = true;
    const take = async () => {
      const news = await ask(reader, 'talks.sync', { talkId, since: cursor });
      assert.equal(news.fresh, false);
      for (const one of news.messages) seen.set(one.id, one);
      talk = news.talk ?? talk;
      cursor = news.cursor;
    };
    const reading = (async () => { while (working) await take(); })();
    const rounds = async (work) => { for (let i = 0; i < 12; i++) await work(i); };
    await Promise.all([
      rounds(async (i) => {
        const { id: messageId } = await say(a, talkId, `a${i}`);
        await ask(a, 'talks.pin', { talkId, messageId });
        await ask(a, 'talks.update', { talkId, name: `Ekipa ${i}` });
      }),
      rounds(async (i) => {
        const { id: messageId } = await say(b, talkId, `b${i}`);
        await ask(b, 'profile.update', { name: `Bartek ${i}` });
        if (i % 3 === 0) await ask(b, 'talks.removeMessage', { talkId, messageId });
        await ask(b, 'talks.update', { talkId, theme: i % 2 ? 'rose' : 'sky' });
      }),
      rounds(async (i) => {
        await ask(a, 'talks.addPeople', { talkId, personIds: [d] });
        await say(d, talkId, `d${i}`);
        await ask(a, 'talks.removePerson', { talkId, personId: d });
      }),
      rounds(async () => {
        const { id: messageId } = await say(c, talkId, { type: 'eta', arriveAt: inMinutes(10) });
        await ask(c, 'talks.setEta', { talkId, messageId, arriveAt: null });
      }),
    ]);
    working = false;
    await reading;
    await take();
    const whole = [];
    for (let page; page !== null;) {
      const answer = await ask(reader, 'talks.messages', { talkId, limit: 50, ...(page && { cursor: page }) });
      whole.push(...answer.items);
      page = answer.cursor;
    }
    // A new name comes with `talk.people`; the messages somebody wrote before keep theirs until the phone reads them again.
    const bare = (one) => ({ ...one, author: one.author.id, content: { ...one.content, person: one.content.person?.id ?? null } });
    check('telefon, który pytał w kółko, ma każdą zmianę: wiadomości, nazwę, kolor, ludzi i przypiętą', [[...seen.values()].sort((x, y) => y.no - x.no).map(bare), [talk.name, talk.theme, talk.code, talk.people, talk.pin?.id]], await (async () => {
      const now = await ask(reader, 'talks.get', { talkId });
      return [whole.map(bare), [now.name, now.theme, now.code, now.people, now.pin?.id]];
    })());
    check('i godziny idą w tę samą stronę co numery', whole.every((one, i) => i === 0 || (whole[i - 1].no > one.no && whole[i - 1].at >= one.at)), true);
  }
} finally {
  await close();
}
