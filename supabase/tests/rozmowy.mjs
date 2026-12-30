/**
 * Zasady rozmów, każda z osobna: kto co widzi, co zostaje po wyjściu, po blokadzie i po skasowaniu, kiedy dzwoni telefon.
 *
 *   node supabase/tests/rozmowy.mjs <baza>
 */
import { randomUUID } from 'node:crypto';
import { ROOM, TALK } from '../../src/view/config/business.ts';
import { WAVE, text, world } from '../../tests/backend/rozmowy-swiat.mjs';

const w = await world(process.argv[2] ?? 'tapi_w_rozmowy');
const { sql, number, ask, no, person, people, friends, venue, upload, opens, photo, voice, say, pair, crew, rest, check } = w;
const list = (ids) => `{${ids.join(',')}}`;
const said = (page) => page.items.map((one) => (one.content.type === 'text' ? one.content.text : one.content.info ?? one.content.type));
const talk = (who, talkId) => ask(who, 'talks.get', { talkId });
const messages = async (who, talkId, more) => said(await ask(who, 'talks.messages', { talkId, limit: 50, ...more }));
const inbox = async (who) => (await ask(who, 'inbox.list', {})).items.map((one) => `${one.title}: ${one.body}`);
const minutes = (n) => new Date(Date.now() + n * 60_000).toISOString();
/** Nobody is looking: whoever has the conversation on the screen gets no notification. */
const away = () => sql('update public.room_members set seen_at = null');
const evening = (who, name = 'Wieczór') => ask(who, 'rooms.create', { name, startsAt: minutes(120) });
/** Every table that could still hold these words. */
async function traces(words) {
  const tables = await sql(`select c.relname as name, n.nspname as schema from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and c.relkind = 'r'`);
  const found = [];
  for (const { schema, name } of tables) if (await number(`select count(*) from ${schema}.${name} x where position($1 in x::text) > 0`, [words])) found.push(name);
  return found;
}

try {
  await sql(`update public.feature_flags set is_on = true where key in ('rooms', 'room_photos', 'friends')`);
  // Domyślna cisza nocna nie ma prawa zależeć od godziny, o której ktoś odpala testy.
  const awake = (...ids) => sql(`update public.profiles set talk_night = '{"on":false}' where id = any ($1::uuid[])`, [list(ids)]);

  {
    const [a, b, c] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(a, b);
    check('we dwoje: tylko ze znajomym', [await no(a, 'talks.openPair', { personId: c }), await no(a, 'talks.openPair', { personId: a }), await no(a, 'talks.openPair', { personId: randomUUID() })], ['not_found', 'not_found', 'not_found']);
    const id = await pair(a, b);
    check('pusta rozmowa czeka poza listą', [(await ask(a, 'talks.list')).items.length, (await ask(b, 'talks.list')).items.length], [0, 0]);
    await say(a, id, 'Cześć');
    const [card] = (await ask(b, 'talks.list')).items;
    check('po pierwszej wiadomości jest u obu, nazwana drugą osobą', [card.name, card.kind, card.unread, card.last.text, card.faces.map((one) => one.name), (await ask(a, 'talks.list')).items[0].name], ['Ania Lis', 'pair', 1, 'Cześć', ['Ania Lis'], 'Bartek Wilk']);
    check('bez linku i bez dodawania', [(await talk(a, id)).code, (await talk(a, id)).can], [null, { write: true, add: false, edit: false, removePeople: false }]);

    await ask(a, 'friends.remove', { personId: b });
    const closed = await talk(b, id);
    check('koniec znajomości: zostaje do czytania', [closed.can.write, closed.closed, await messages(b, id)], [false, 'not_friends', ['Cześć']]);
    const messageId = (await ask(a, 'talks.messages', { talkId: id })).items[0].id;
    check('i nikt w niej nic nie zmieni', await Promise.all([
      no(b, 'talks.send', { talkId: id, content: text('Halo') }), no(b, 'talks.react', { talkId: id, messageId, key: 'heart' }), no(a, 'talks.edit', { talkId: id, messageId, text: 'x' }), no(a, 'talks.pin', { talkId: id, messageId }), no(a, 'talks.update', { talkId: id, theme: 'sky' }),
    ]), Array(5).fill('not_allowed: state'));
    await friends(a, b);
    check('ponowna znajomość ją otwiera', [(await talk(b, id)).can.write, await pair(b, a)], [true, id]);
  }

  {
    const ids = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot', 'Darek Ryś');
    await friends(...ids);
    await awake(...ids);
    const [a, b, c, d] = ids;
    const room = await crew(a, [b]);
    const early = await say(a, room.id, 'Zanim przyszła Celina');
    await ask(c, 'talks.join', { code: room.code });
    await say(b, room.id, 'Już jest', { replyTo: early.id });
    const { items: [last] } = await ask(c, 'talks.messages', { talkId: room.id });
    check('kto dołącza, nie widzi, co było przed nim, ani w cytacie', [await messages(c, room.id), last.reply.text, last.reply.type], [['Już jest', 'joined'], null, 'text']);
    check('ani nie zareaguje, ani nie przypnie, ani nie odpowie na to', [await no(c, 'talks.react', { talkId: room.id, messageId: early.id, key: 'heart' }), await no(c, 'talks.pin', { talkId: room.id, messageId: early.id }), await no(c, 'talks.send', { talkId: room.id, content: text('x'), replyTo: early.id })], ['not_found', 'not_found', 'not_found']);
    await ask(a, 'talks.pin', { talkId: room.id, messageId: early.id });
    check('przypiętej sprzed swojego wejścia nie widzi', [(await talk(b, room.id)).pin.content.text, (await talk(c, room.id)).pin], ['Zanim przyszła Celina', null]);

    const shot = await photo(b);
    const picture = await say(b, room.id, { type: 'photo', photo: shot, text: 'Stolik' });
    const sound = await voice(b);
    await say(b, room.id, { type: 'voice', voice: sound });
    check('zdjęcie i głosówkę otworzy każdy z rozmowy i nikt więcej', [await opens(a, shot.ref), await opens(c, sound.ref), await opens(d, shot.ref), await opens(d, sound.ref)], [true, true, false, false]);
    check('cudzego pliku ani tego samego drugi raz nie wyśle nikt', [await no(c, 'talks.send', { talkId: room.id, content: { type: 'photo', photo: shot } }), await no(b, 'talks.send', { talkId: room.id, content: { type: 'voice', voice: sound } })], ['invalid: content.photo.ref unknown', 'invalid: content.voice.ref unknown']);
    check('głosówka: 60 sekund i pełna fala', [await no(b, 'talks.send', { talkId: room.id, content: { type: 'voice', voice: { ...(await voice(b)), seconds: TALK.voiceSeconds + 1 } } }), await no(b, 'talks.send', { talkId: room.id, content: { type: 'voice', voice: { ...(await voice(b)), wave: WAVE.slice(1) } } })], ['invalid: content.voice too_big', 'invalid: content.voice format']);

    await ask(c, 'talks.leave', { talkId: room.id });
    check('po wyjściu nic: rozmowa, wiadomości, odświeżanie, pisanie, pliki', [await no(c, 'talks.get', { talkId: room.id }), await no(c, 'talks.messages', { talkId: room.id }), await no(c, 'talks.sync', { talkId: room.id, since: '1.1.1' }), await no(c, 'talks.send', { talkId: room.id, content: text('x') }), await opens(c, shot.ref), (await ask(c, 'talks.list')).items.length], ['not_found', 'not_found', 'not_found', 'not_found', false, 0]);
    await ask(a, 'talks.addPeople', { talkId: room.id, personIds: [c] });
    check('kto wyszedł sam, tego nikt nie dopisze z powrotem', (await talk(a, room.id)).people.map((one) => one.name), ['Ania Lis', 'Bartek Wilk']);
    await say(a, room.id, 'Bez Celiny');
    await ask(c, 'talks.join', { code: room.code });
    check('wraca linkiem i widzi od nowa', await messages(c, room.id), ['joined']);

    await ask(a, 'talks.removePerson', { talkId: room.id, personId: c });
    const { code } = await talk(a, room.id);
    check('wyproszenie zmienia link, a nowy też jej nie wpuści', [code !== room.code, await no(c, 'talks.join', { code: room.code }), await no(c, 'talks.join', { code })], [true, 'not_found', 'not_found']);
    await ask(b, 'talks.addPeople', { talkId: room.id, personIds: [c, d] });
    check('dopisze ją tylko założyciel', (await talk(b, room.id)).people.map((one) => one.name), ['Ania Lis', 'Bartek Wilk', 'Darek Ryś']);
    await ask(a, 'talks.addPeople', { talkId: room.id, personIds: [c] });
    check('i dopisuje', (await talk(b, room.id)).people.map((one) => one.name), ['Ania Lis', 'Bartek Wilk', 'Darek Ryś', 'Celina Kot']);
    check('role: wyproszenie i nowy link tylko założyciel', [await no(b, 'talks.removePerson', { talkId: room.id, personId: c }), await no(b, 'talks.renewCode', { talkId: room.id }), await no(b, 'talks.removePerson', { talkId: room.id, personId: a })], Array(3).fill('not_allowed: role'));
    await ask(a, 'talks.leave', { talkId: room.id });
    check('założyciel wychodzi: przejmuje najdłużej obecny', (await talk(d, room.id)).people.map((one) => [one.name, one.owner]), [['Bartek Wilk', true], ['Darek Ryś', false], ['Celina Kot', false]]);
    await ask(a, 'talks.removeMessage', { talkId: room.id, messageId: early.id });
    check('swoją wiadomość zabierze się i po wyjściu', (await ask(b, 'talks.messages', { talkId: room.id, limit: 50 })).items.find((one) => one.id === early.id).content, { type: 'removed', by: 'author' });
    await ask(b, 'talks.removeMessage', { talkId: room.id, messageId: picture.id });
    check('usunięte zdjęcie przestaje się otwierać, także autorowi', [await opens(d, shot.ref), await opens(b, shot.ref)], [false, false]);
    for (const who of [b, c, d]) await ask(who, 'talks.leave', { talkId: room.id });
    check('ostatni gasi światło', [await number('select count(*) from public.rooms where id = $1::uuid', [room.id]), await number('select count(*) from public.room_messages where room_id = $1::uuid', [room.id])], [0, 0]);
  }

  {
    const ids = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(...ids);
    await awake(...ids);
    const [a, b, c] = ids;
    const two = await pair(a, b);
    const three = (await crew(c, [a, b])).id;
    const shot = await photo(b);
    await say(b, two, { type: 'photo', photo: shot });
    await say(a, two, 'Piszę');
    const word = await say(b, three, 'Od Bartka');
    await say(a, three, 'Odpowiadam', { replyTo: word.id });
    await ask(b, 'talks.sync', { talkId: three, doing: 'typing', readTo: word.no });
    const before = (await ask(a, 'talks.sync', { talkId: three })).cursor;
    await away();
    check('przed blokadą skrzynka mówi o obu rozmowach', (await inbox(a)).filter((one) => one.includes('Bartek')).length > 0, true);
    await ask(a, 'friends.block', { personId: b });
    for (const [who, name] of [[a, 'kto blokuje'], [b, 'kto jest zablokowany']]) {
      check(`blokada, ${name}: rozmowy we dwoje nie ma nigdzie`, [
        await no(who, 'talks.get', { talkId: two }), await no(who, 'talks.messages', { talkId: two }), await no(who, 'talks.sync', { talkId: two }), await no(who, 'talks.send', { talkId: two, content: text('x') }), await no(who, 'talks.markRead', { talkId: two }),
        (await ask(who, 'talks.list')).items.map((one) => one.kind), await opens(who, shot.ref), await no(who, 'talks.openPair', { personId: who === a ? b : a }),
      ], ['not_found', 'not_found', 'not_found', 'not_found', 'not_found', ['crew'], false, 'not_found']);
    }
    check('w skrzynce też', [(await inbox(a)).filter((one) => one.includes('Bartek')), (await inbox(b)).filter((one) => one.startsWith('Ania:'))], [[], []]);
    check('we wspólnej ekipie nie widzę jego słów, on moje tak', [await messages(a, three), await messages(b, three)], [['Odpowiadam', 'created'], ['Odpowiadam', 'Od Bartka', 'created']]);
    const after = await ask(a, 'talks.sync', { talkId: three, since: before });
    check('telefon zaczyna od nowa i nie widzi, że on pisze ani dokąd doczytał', [after.fresh, after.doing, after.reads.map((one) => one.personId), after.messages.find((one) => one.content.text === 'Odpowiadam').reply.text], [true, [], [c], null]);
    await say(b, three, 'Hop hop');
    check('i nic od niego nie dzwoni', [(await inbox(a)).filter((one) => one.includes('Hop')), (await ask(a, 'talks.list')).items[0].unread], [[], 0]);
    await ask(a, 'friends.unblock', { personId: b });
    check('samo odblokowanie: rozmowa wraca do czytania', [(await talk(a, two)).closed, (await messages(a, three))[0]], ['not_friends', 'Hop hop']);
    await friends(a, b);
    check('a ponowna znajomość otwiera ją razem ze starą treścią', [(await talk(b, two)).can.write, await messages(b, two)], [true, ['Piszę', 'photo']]);

    const alone = await crew(a, []);
    await ask(a, 'friends.block', { personId: b });
    check('link osoby, z którą jest blokada, nie działa i nie mówi dlaczego', [await no(b, 'talks.preview', { code: alone.code }), await no(b, 'talks.join', { code: alone.code }), (await ask(null, 'talks.preview', { code: alone.code })).host], ['not_found', 'not_found', 'Ania']);
    const shared = await crew(a, [c]);
    await ask(c, 'talks.addPeople', { talkId: shared.id, personIds: [b] });
    check('ani nikt inny jej tam nie dopisze', (await talk(a, shared.id)).people.length, 2);
  }

  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    await awake(a, b);
    const id = await pair(a, b);
    const onceKey = randomUUID();
    const secret = `sekret${randomUUID().slice(0, 8)}`;
    const one = await say(a, id, `${secret} pierwszy`, { onceKey });
    await ask(b, 'talks.react', { talkId: id, messageId: one.id, key: 'wow' });
    await say(b, id, 'Co?', { replyTo: one.id });
    await ask(a, 'talks.edit', { talkId: id, messageId: one.id, text: 'już nic' });
    check('po edycji stare słowa nie zostają w żadnej tabeli', await traces(secret), []);
    check('skrzynka mówi już nowymi', await inbox(b), ['Ania: już nic']);
    const two = await say(a, id, `${secret} drugi`);
    await ask(a, 'talks.pin', { talkId: id, messageId: two.id });
    await ask(a, 'talks.removeMessage', { talkId: id, messageId: two.id });
    check('po usunięciu też, a przypięcie i wpis w skrzynce znikają', [await traces(secret), (await talk(b, id)).pin, (await inbox(b)).filter((entry) => entry.startsWith('Ania'))], [[], null, []]);
    check('powtórka po zgubionej odpowiedzi oddaje wiadomość taką, jaka jest', (await say(a, id, `${secret} pierwszy`, { onceKey })).content.text, 'już nic');
    await sql(`update public.room_messages set at = at - interval '16 minutes' where id = $1::uuid`, [one.id]);
    check('po kwadransie edycji nie ma', [await no(a, 'talks.edit', { talkId: id, messageId: one.id, text: 'x' }), await no(b, 'talks.edit', { talkId: id, messageId: one.id, text: 'x' })], [`conflict: too_late`, 'not_found']);
    const [{ text: quote }] = [(await ask(b, 'talks.messages', { talkId: id, limit: 50 })).items.find((message) => message.reply).reply];
    check('cytat mówi to, co mówi dziś cytowana', quote, 'już nic');
    const mentioned = await say(a, id, '@Bartek chodź', { mentions: [{ personId: b, name: 'Bartek' }, { personId: randomUUID(), name: 'chodź' }, { personId: a, name: 'Ania' }] });
    check('wzmianka tylko o kimś, kto tu jest i stoi w tekście', mentioned.mentions, [{ personId: b, name: 'Bartek' }]);
  }

  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const id = await pair(a, b);
    const v = await venue('Kawiarnia Pod Lisem');
    check('„Jestem tu” o lokalu: najpierw stuknięcie', await no(a, 'talks.send', { talkId: id, content: { type: 'here', venueId: v } }), 'not_allowed: needs_tap');
    check('naklejka lokalu: tylko tam, gdzie się było', [await ask(a, 'talks.stickers'), await no(a, 'talks.send', { talkId: id, content: { type: 'sticker', venueId: v } })], [[], 'not_found']);
    await sql(`insert into public.taps (user_id, venue_id, at, visit_no, cell) values ($1::uuid, $2, now() - interval '10 minutes', 1, '0_0')`, [a, v]);
    check('po stuknięciu tak', [(await say(a, id, { type: 'here', venueId: v })).content.here.venue.name, (await say(a, id, { type: 'sticker', venueId: v })).content.sticker.venue.id, (await ask(a, 'talks.stickers')).map((one) => one.id), await ask(b, 'talks.stickers')], ['Kawiarnia Pod Lisem', v, [v], []]);
    await sql(`update public.taps set at = now() - interval '5 hours' where user_id = $1::uuid`, [a]);
    check('po kilku godzinach „Jestem tu” już nie', await no(a, 'talks.send', { talkId: id, content: { type: 'here', venueId: v } }), 'not_allowed: needs_tap');

    const here = await say(a, id, { type: 'here', point: { lat: 50.0612, lng: 19.9371 } });
    const { cursor } = await ask(b, 'talks.sync', { talkId: id });
    await sql(`update public.room_messages set at = at - interval '25 hours' where id = $1::uuid`, [here.id]);
    await sql('select private.tick()');
    const news = await ask(b, 'talks.sync', { talkId: id, since: cursor });
    check('punkt z mapy po dobie znika także z bazy, a telefon się o tym dowiaduje', [news.messages.find((one) => one.id === here.id).content.here.point, await number(`select count(*) from public.room_messages where id = $1::uuid and data ? 'point'`, [here.id])], [null, 0]);
  }

  {
    const ids = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(...ids);
    const [a, b, c] = ids;
    const { id } = await crew(a, [b, c]);
    const start = await ask(b, 'talks.sync', { talkId: id });
    const quiet = await ask(b, 'talks.sync', { talkId: id, since: start.cursor });
    check('bez zmian: ten sam kursor i pusto', [quiet.cursor, quiet.fresh, quiet.messages, quiet.talk], [start.cursor, false, [], null]);
    const one = await say(a, id, 'Raz');
    const two = await say(a, id, 'Dwa');
    let news = await ask(b, 'talks.sync', { talkId: id, since: start.cursor, readTo: two.no });
    check('tylko nowe', [news.messages.map((m) => m.content.text), news.readTo], [['Dwa', 'Raz'], start.readTo]);
    await say(c, id, 'Trzy', { replyTo: one.id });
    news = await ask(b, 'talks.sync', { talkId: id, since: news.cursor });
    await ask(c, 'talks.react', { talkId: id, messageId: one.id, key: 'clap' });
    news = await ask(b, 'talks.sync', { talkId: id, since: news.cursor });
    check('reakcja: przychodzi ta jedna i ta, która ją cytuje', [news.messages.map((m) => m.content.text), news.messages[1].reactions.map((r) => [r.name, r.key]), news.readTo], [['Trzy', 'Raz'], [['Celina', 'clap']], two.no]);
    await ask(c, 'talks.react', { talkId: id, messageId: one.id, key: 'clap' });
    check('ta sama drugi raz: cisza', (await ask(b, 'talks.sync', { talkId: id, since: news.cursor })).messages, []);
    await ask(c, 'talks.update', { talkId: id, name: 'Nowa nazwa' });
    news = await ask(b, 'talks.sync', { talkId: id, since: news.cursor });
    check('nazwa: nowa rozmowa i jedna linia', [news.talk.name, said({ items: news.messages })], ['Nowa nazwa', ['renamed']]);
    await ask(b, 'talks.setPrefs', { talkId: id, mute: 'always' });
    check('moje przełączniki też', [(await ask(b, 'talks.sync', { talkId: id, since: news.cursor })).talk?.muted, (await ask(a, 'talks.sync', { talkId: id, since: news.cursor })).talk], [{ until: null }, null]);

    const reads = async (who) => (await ask(who, 'talks.sync', { talkId: id })).reads.map((r) => r.personId).sort();
    check('odczyty innych widać', await reads(a), [b, c].sort());
    await ask(b, 'talks.setPrefs', { talkId: id, receipts: false });
    check('wyłączone działają w obie strony', [await reads(a), await reads(b)], [[c], []]);
    await ask(c, 'talks.sync', { talkId: id, doing: 'recording' });
    check('kto nagrywa', (await ask(a, 'talks.sync', { talkId: id })).doing, [{ personId: c, what: 'recording' }]);
    await sql(`update public.room_members set doing_at = doing_at - make_interval(secs => $1::integer) where user_id = $2::uuid`, [TALK.doingSeconds, c]);
    check('po kilku sekundach już nie', (await ask(a, 'talks.sync', { talkId: id })).doing, []);

    const { cursor } = await ask(b, 'talks.sync', { talkId: id });
    await sql(`insert into public.room_messages (room_id, user_id, type, text) select $1::uuid, $2::uuid, 'text', 'm' || i from generate_series(1, $3::integer) i`, [id, a, TALK.syncMax + 1]);
    news = await ask(b, 'talks.sync', { talkId: id, since: cursor });
    check('za dużo zmian: najnowsza strona zamiast różnicy', [news.fresh, news.messages.length, typeof news.older], [true, TALK.page, 'string']);
    const all = [...news.messages];
    for (let next = news.older; next;) {
      const page = await ask(b, 'talks.messages', { talkId: id, cursor: next, limit: 50 });
      all.push(...page.items);
      next = page.cursor;
    }
    check('a starsze dochodzą bez dziur i powtórek', [all.length, new Set(all.map((m) => m.id)).size, all.every((m, i) => !i || all[i - 1].no > m.no)], [await number('select count(*) from public.room_messages where room_id = $1::uuid', [id]), all.length, true]);
    await ask(b, 'talks.markRead', { talkId: id });
    check('„przeczytane” z listy', [(await ask(b, 'talks.list')).unread, (await ask(b, 'talks.list')).items[0].unread], [0, 0]);
    check('kursor z przyszłości albo zepsuty: od nowa, bez błędu', await Promise.all(['999999.1.1', 'x', '1.99.1', ''].map(async (since) => (await ask(b, 'talks.sync', { talkId: id, since })).fresh)), [true, true, true, true]);
  }

  {
    const ids = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(...ids);
    await awake(...ids);
    const [a, b, c] = ids;
    await ask(b, 'push.register', { token: 'ExponentPushToken[rozmowyBartka1]', platform: 'ios' });
    await sql('delete from public.push_outbox');
    const { id } = await crew(a, [b, c]);
    const pushes = async () => (await sql(`select n.body, o.silent::text as silent, o.state from public.push_outbox o join public.notifications n on n.id = o.notification_id where n.user_id = $1::uuid and n.kind <> 'talk_added' order by o.id`, [b])).map((one) => `${one.body} ${one.silent === 'true' || one.silent === 't' ? 'cicho' : 'głośno'} ${one.state}`).sort();
    const take = async () => JSON.parse((await sql(`select public.edge_push_take('{}')::text as r`))[0].r).messages;
    check('dodana osoba dostaje wiadomość', await inbox(b), ['Ania dodaje Cię do rozmowy: Ekipa']);
    await take();
    await say(a, id, 'Pierwsza');
    check('pierwsza dzwoni', [await inbox(b), await pushes()], [['Ekipa: Ania: Pierwsza', 'Ania dodaje Cię do rozmowy: Ekipa'], ['Ania: Pierwsza głośno waiting']]);
    await say(a, id, 'Druga');
    check('druga podmienia wpis, a głośna w kolejce zostaje głośna', [(await inbox(b)).length, await pushes()], [2, ['Ania: Druga głośno waiting']]);
    const [push] = await take();
    check('w wysyłce jest najnowsza treść', [push.body, push.silent, push.link], ['Ania: Druga', false, { to: 'talk', talkId: id }]);
    await say(c, id, 'Trzecia');
    check('trzecia przychodzi po cichu', (await take()).map((one) => [one.body, one.silent]), [['Celina: Trzecia', true]]);
    await say(c, id, 'Czwarta');
    await ask(b, 'talks.sync', { talkId: id, readTo: 10 ** 9 });
    check('zajrzał, zanim wyszła: nie ma o czym dzwonić', [await take(), (await ask(b, 'inbox.list', {})).items.filter((one) => !one.read).length], [[], 0]);
    await say(c, id, 'Piąta');
    check('kto ma rozmowę na ekranie, nie dostaje nic', (await ask(b, 'inbox.list', {})).items.filter((one) => !one.read).length, 0);
    await away();
    await say(c, id, 'Szósta');
    check('po zajrzeniu następna dzwoni znowu', (await take()).map((one) => [one.body, one.silent]), [['Celina: Szósta', false]]);
    await ask(b, 'talks.markRead', { talkId: id });

    await ask(b, 'talks.setPrefs', { talkId: id, mute: 'hour' });
    await say(c, id, 'Wyciszone');
    await say(c, id, '@Bartek hej', { mentions: [{ personId: b, name: 'Bartek' }] });
    check('wyciszona milczy, wzmianka też, póki na to nie pozwolę', [await take(), (await ask(b, 'talks.list')).items[0].called, (await ask(b, 'talks.list')).unread], [[], true, 1]);
    await ask(b, 'talks.setPrefs', { talkId: id, mentionsRing: true });
    await say(c, id, '@Bartek hej hej', { mentions: [{ personId: b, name: 'Bartek' }] });
    check('po zgodzie wzmianka przebija', (await take()).map((one) => [one.title, one.body, one.silent]), [['Ekipa', 'Celina do Ciebie: @Bartek hej hej', false]]);
    await ask(b, 'talks.markRead', { talkId: id });
    await sql(`update public.room_members set muted_until = now() - interval '1 second' where user_id = $1::uuid and room_id = $2::uuid`, [b, id]);
    await say(c, id, 'Po godzinie');
    check('po godzinie wyciszenie mija samo', [(await take()).map((one) => one.body), (await talk(b, id)).muted], [['Celina: Po godzinie'], null]);
    await ask(b, 'talks.markRead', { talkId: id });
    await ask(b, 'talks.setPrefs', { talkId: id, mute: 'morning' });
    check('do rana znaczy do 8:00', [new Intl.DateTimeFormat('pl', { timeZone: 'Europe/Warsaw', timeStyle: 'short' }).format(new Date((await talk(b, id)).muted.until)), new Date((await talk(b, id)).muted.until) > new Date()], [TALK.morning.replace(/^0/, ''), true].map((one) => (typeof one === 'string' ? one.padStart(5, '0') : one)));
    await ask(b, 'talks.setPrefs', { talkId: id, mute: null });

    // Noc, która trwa teraz: od godziny wstecz do godziny naprzód.
    const [{ from, to }] = await sql(`select to_char(now() at time zone 'Europe/Warsaw' - interval '1 hour', 'HH24:MI') as from, to_char(now() at time zone 'Europe/Warsaw' + interval '1 hour', 'HH24:MI') as to`);
    await ask(b, 'talks.setNight', { on: true, from, to });
    await say(a, id, 'W nocy');
    check('w nocy przychodzi po cichu', (await take()).map((one) => [one.body, one.silent]), [['Ania: W nocy', true]]);
    await ask(b, 'talks.setNight', { on: false });
    await say(a, id, 'Rano');
    check('i nie zużywa dzwonka: rano pierwsza dzwoni', (await take()).map((one) => [one.body, one.silent]), [['Ania: Rano', false]]);
    const last = await say(a, id, 'Do skasowania');
    await ask(a, 'talks.removeMessage', { talkId: id, messageId: last.id });
    check('usunięta, zanim wyszła, nie wychodzi', [await take(), (await inbox(b)).filter((one) => one.includes('skasowania'))], [[], []]);
    await ask(b, 'inbox.setPrefs', { social: false });
    await say(a, id, 'Bez dzwonka');
    check('wyłączone powiadomienia znajomych: wpis jest, telefon milczy', [await take(), (await inbox(b))[0]], [[], 'Ekipa: Ania: Bez dzwonka']);
    await say(a, id, { type: 'voice', voice: await voice(a, 7) });
    check('głosówka ma w powiadomieniu swoje słowa', (await inbox(b))[0], 'Ekipa: Ania: Głosówka, 0:07');
    await ask(b, 'talks.leave', { talkId: id });
    check('wyjście sprząta skrzynkę', await inbox(b), []);
  }

  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    await awake(a, b);
    const night = await evening(a);
    await ask(a, 'talks.addPeople', { talkId: night.id, personIds: [b] });
    await say(b, night.id, { type: 'sticker', key: 'dance' });
    const [room, seen] = [await ask(b, 'rooms.get', { roomId: night.id }), await talk(b, night.id)];
    check('wieczór to ta sama rozmowa w obu drzwiach', [seen.kind, seen.name, seen.people.length, room.people.length, seen.code === room.code, seen.evening.startsAt === room.startsAt, seen.unread === room.unread], ['evening', 'Wieczór', 2, 2, true, true, true]);
    check('stary ekran dostaje linię tekstu', (await ask(a, 'rooms.messages', { roomId: night.id })).items.map((one) => one.content.type), ['text', 'info', 'info']);
    check('wieczoru nie widać w ekipach ani odwrotnie', [await no(b, 'talks.join', { code: night.code }), await no(b, 'rooms.get', { roomId: (await crew(b, [])).id }), (await ask(b, 'rooms.mine')).length], ['not_found', 'not_found', 1]);
    await sql(`update public.rooms set starts_at = now() - interval '1 day', reveal_at = now() - interval '1 minute' where id = $1::uuid`, [night.id]);
    const { cursor } = await ask(b, 'talks.sync', { talkId: night.id });
    await sql('select private.tick()');
    const done = await ask(b, 'talks.sync', { talkId: night.id, since: cursor });
    check('po odsłonięciu nikt już nie dołączy, a telefon o tym wie', [done.talk.code, done.talk.can.add, await no(a, 'talks.addPeople', { talkId: night.id, personIds: [b] }).then((why) => why.split(':')[0]), done.talk.can.write], [null, false, 'expired', true]);
  }

  {
    const [a, b, admin] = await people('Ania Lis', 'Bartek Wilk', 'Ola Admin');
    await friends(a, b);
    await sql('insert into public.app_admins (user_id) values ($1::uuid)', [admin]);
    const id = await pair(a, b);
    const bad = await say(a, id, 'Bardzo brzydko');
    const shot = await photo(a);
    const picture = await say(a, id, { type: 'photo', photo: shot, text: 'Obrazek' });
    const report = (who, targetId) => ({ target: 'room_message', targetId, reason: 'offensive', message: '', ...(who === null && { email: 'x@y.pl' }) });
    check('zgłosi tylko ten, kto widzi wiadomość', await no(admin, 'reports.create', report(admin, bad.id)), 'not_found');
    check('admin nie otwiera prywatnych plików ot tak', await opens(admin, shot.ref), false);
    await ask(b, 'reports.create', report(b, bad.id));
    await ask(b, 'reports.create', report(b, picture.id));
    const { items } = await ask(admin, 'admin.queue.list', { kinds: ['report'] });
    check('admin widzi zgłoszone słowa i zdjęcie, otwiera tylko zgłoszone', [items.map((one) => one.report.text).sort(), items.some((one) => one.report.photo?.ref === shot.ref), await opens(admin, shot.ref)], [['Bardzo brzydko', 'Obrazek'], true, true]);
    const item = items.find((one) => one.report.text === 'Bardzo brzydko');
    const { decisionId } = await ask(admin, 'admin.queue.decide', { itemId: item.id, approve: true, reason: 'offensive', text: 'Bez tego.' });
    const now = async () => (await ask(b, 'talks.messages', { talkId: id })).items.find((one) => one.id === bad.id).content;
    check('po decyzji: usunięta przez TAPI', await now(), { type: 'removed', by: 'tapi' });
    await ask(admin, 'admin.queue.undo', { decisionId });
    check('po „Cofnij” wraca cała', await now(), { type: 'text', text: 'Bardzo brzydko' });
    await ask(admin, 'admin.queue.decide', { itemId: item.id, approve: true, reason: 'offensive', text: 'Bez tego.' });
    await sql(`update public.room_messages set removed_at = now() - interval '61 minutes' where id = $1::uuid`, [bad.id]);
    await sql('select private.tick()');
    check('po godzinie treść znika naprawdę', [await number('select count(*) from public.room_messages where text is not null and id = $1::uuid', [bad.id]), await now()], [0, { type: 'removed', by: 'tapi' }]);
  }

  {
    const ids = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(...ids);
    await awake(...ids);
    const [a, b, c] = ids;
    const two = await pair(a, b);
    const secret = `slady${randomUUID().slice(0, 8)}`;
    const three = (await crew(a, [b, c], 'Trójka')).id;
    const shot = await photo(a);
    await say(a, two, secret);
    await say(a, three, { type: 'photo', photo: shot, text: secret });
    const poll = await say(b, three, { type: 'poll', topic: 'own', question: 'Kiedy?', many: false, options: [{ text: 'Dziś' }, { text: 'Jutro' }] });
    await ask(a, 'talks.votePoll', { talkId: three, messageId: poll.id, optionIds: [poll.content.poll.options[0].id] });
    await ask(a, 'talks.react', { talkId: three, messageId: poll.id, key: 'fire' });
    const draw = await say(b, three, { type: 'draw', personIds: [a, b, c] });
    const out = (await ask(a, 'account.export')).data;
    check('eksport: rozmowy, wiadomości, reakcje i głosy', [out.rooms.map((one) => one.room).sort(), out.messages.filter((one) => one.content.text === secret).length, out.reactions[0].key, out.pollVotes[0].option.text], [['Bartek', 'Trójka'], 2, 'fire', 'Dziś']);
    check('w eksporcie nie ma cudzych słów', JSON.stringify(out).includes('Kiedy?'), false);
    const { cursor } = await ask(c, 'talks.sync', { talkId: three });
    await sql('select private.erase_person($1::uuid)', [a]);
    check('usunięte konto: ani słowa, ani pliku, ani rozmowy we dwoje', [await traces(secret), await no(b, 'talks.get', { talkId: two }), await opens(b, shot.ref)], [[], 'not_found', false]);
    // Numer w cudzym losowaniu trzyma jego wynik i nie prowadzi już do nikogo.
    check('numer osoby zostaje tylko w losowaniu, które zrobił ktoś inny', [await traces(a), await number('select count(*) from public.room_messages x where position($1 in x::text) > 0 and x.id <> $2::uuid', [a, draw.id])], [['room_messages'], 0]);
    const news = await ask(c, 'talks.sync', { talkId: three, since: cursor });
    check('telefony pozostałych zaczynają od nowa', [news.fresh, news.talk.people.map((one) => [one.name, one.owner]), news.messages.map((one) => one.content.type)], [true, [['Bartek Wilk', true], ['Celina Kot', false]], ['draw', 'poll']]);
    const pool = news.messages.find((one) => one.id === draw.id).content.draw.pool;
    check('w starym losowaniu zostaje kreska zamiast imienia', [pool.map((one) => one.name), news.messages[1].reactions, news.messages[1].content.poll.voters], [['—', 'Bartek Wilk', 'Celina Kot'], [], 0]);
    await sql(`update storage.objects set created_at = now() - interval '2 days'`);
    const waste = JSON.parse((await sql(`select public.edge_files_take('{"limit":1000}')::text as r`))[0].r).files.map((one) => `${one.bucket}/${one.path}`);
    check('plik idzie do skasowania', waste.includes(shot.ref), true);

    const kept = await photo(b);
    const live = await say(b, three, { type: 'photo', photo: kept });
    const face = await photo(b, 'talk_picture');
    await ask(b, 'talks.update', { talkId: three, picture: face });
    await sql(`update storage.objects set created_at = now() - interval '2 days'`);
    const files = async () => JSON.parse((await sql(`select public.edge_files_take('{"limit":1000}')::text as r`))[0].r).files.map((one) => `${one.bucket}/${one.path}`);
    check('używane pliki zostają, zdjęcie ekipy widzą tylko jej ludzie', [(await files()).filter((one) => [kept.ref, face.ref].includes(one)), await opens(c, face.ref), await opens(await person(), face.ref)], [[], true, false]);
    await ask(b, 'talks.removeMessage', { talkId: three, messageId: live.id });
    check('po usunięciu wiadomości jej zdjęcie idzie do kosza', (await files()).includes(kept.ref), true);

    await sql(`update public.room_messages set at = now() - interval '366 days' where id = $1::uuid`, [draw.id]);
    await sql('select private.tick()');
    check('po roku wiadomość znika, młodsze zostają', (await ask(c, 'talks.messages', { talkId: three, limit: 50 })).items.map((one) => one.content.type), ['info', 'removed', 'poll']);
  }

  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    const id = await pair(a, b);
    const day = async (n, bucket) => sql(`insert into public.rate_counters (bucket, subject, n) values ($1, $2, $3::integer) on conflict (bucket, subject) do update set n = excluded.n, since = now()`, [bucket, a, n]);
    await day(TALK.photosPerDay, 'talk_photo');
    await day(TALK.voicesPerDay, 'talk_voice');
    check('dzienny limit zdjęć i głosówek', [await no(a, 'talks.send', { talkId: id, content: { type: 'photo', photo: await photo(a) } }), await no(a, 'talks.send', { talkId: id, content: { type: 'voice', voice: await voice(a) } })], ['limit: photos', 'limit: messages']);
    await rest();
    check('za długie, puste, nieznane', [await no(a, 'talks.send', { talkId: id, content: text('a'.repeat(5_000)) }), await no(a, 'talks.send', { talkId: id, content: text('  ') }), await no(a, 'talks.send', { talkId: id, content: { type: 'gif' } })], ['invalid: content.text too_long', 'invalid: content.text required', 'invalid: content unknown']);
    check('za dużo osób naraz', await no(a, 'talks.create', { name: 'Tłum', personIds: Array.from({ length: TALK.crewMembers }, () => randomUUID()) }), 'limit: members');
    const stranger = await person();
    check('plik do rozmowy wyśle tylko ktoś, kto jakąś ma, i tylko tam, gdzie wolno', [await upload(stranger, `talk/${randomUUID()}.jpg`, 'image/jpeg'), await upload(a, `talk/${randomUUID()}.html`, 'text/html'), await upload(a, `room/${randomUUID()}.m4a`, 'audio/mp4'), await upload(a, `talk/${randomUUID()}.webm`, 'audio/webm')].map((status) => status === 200), [false, false, false, true]);
    await sql(`update public.feature_flags set is_on = false where key = 'room_photos'`);
    check('wyłączone zdjęcia', await no(a, 'talks.send', { talkId: id, content: { type: 'photo', photo: { ref: 'private/talk/aaaaaaaaaaaaaaaaaaaa.jpg' } } }), 'not_allowed: off');
    await sql(`update public.feature_flags set is_on = false where key = 'friends'`);
    check('wyłączeni znajomi: rozmowy we dwoje nie przyjmują wiadomości, ale dają się czytać', [await no(a, 'talks.send', { talkId: id, content: text('x') }), (await ask(a, 'talks.messages', { talkId: id })).items.length], ['not_allowed: off', 0]);
    await sql(`update public.feature_flags set is_on = true where key in ('room_photos', 'friends')`);
    await sql('update public.profiles set blocked_at = now() where id = $1::uuid', [b]);
    check('konto zablokowane przez TAPI: nic z tych rzeczy', [await no(b, 'talks.list', {}), await no(b, 'talks.send', { talkId: id, content: text('x') })], ['not_allowed: blocked', 'not_allowed: blocked']);
  }
  check('ROOM.members dalej rządzi wieczorem', ROOM.members < TALK.crewMembers, true);
} finally {
  await w.close();
}
