/**
 * Relacje znajomych, kapsuła czasu i otwarte grupy w rękach włamywacza i pechowca: zajrzeć przed czasem, także do swojego,
 * zobaczyć ukryte, wejść bez pytania, dowiedzieć się o odmowie, zrobić wszystko naraz i nie zostawić nic po usuniętym koncie.
 *
 *   node supabase/tests/spolecznosc-atak.mjs <baza>
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CAPSULE, GROUP, MOMENT, TALK } from '../../src/view/config/business.ts';
import { codes, text, times, world } from '../../tests/backend/rozmowy-swiat.mjs';

const { sql, number, call, ask, no, people, friends, venue, opens, photo, voice, say, pair, crew, rest, together, check, close } = await world(process.argv[2] ?? 'tapi_w_rozmowy');
const day = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const colour = (words, more = {}) => ({ theme: 'peach', text: words, ...more });
const inbox = async (who) => (await ask(who, 'inbox.list', {})).items;
const tick = () => sql('select private.tick()');
/** Wszystko, co stoi w bazie: w ilu tabelach leżą te słowa. */
async function traces(words) {
  const tables = await sql(`select c.relname as name, n.nspname as schema from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and c.relkind = 'r'`);
  const found = [];
  for (const { schema, name } of tables) if (await number(`select count(*) from ${schema}.${name} x where position($1 in x::text) > 0`, [words])) found.push(name);
  return found;
}
/**
 * Pyta w imieniu tej osoby każdą funkcję, jaką ma telefon i jaka tylko czyta, z numerami, które ta osoba mogłaby zdobyć, i mówi,
 * która odpowiedź albo odmowa zawiera któreś ze słów. Nowa funkcja trafia tu sama.
 */
async function leaks(who, args, words) {
  const methods = await sql(`select p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\\_%' and has_function_privilege('authenticated', p.oid, 'execute')
    and p.proname !~ '_(add|remove|create|update|delete|set|save|send|put|open|seal|leave|publish|unpublish|ask|answer|accept|block|unblock|reply|react|hide|decide|undo|start|cancel|claim|renew|mark|end|keep|join|vote|pin|edit|draw|suspend|restore|adjust|broadcast|request|register|scan|redeem|sign|import|upload|read|seen|take|confirm)(_|$)'`);
  assert.ok(methods.length > 60, `tylko ${methods.length} funkcji`);
  const found = [];
  for (const { name } of methods) {
    const method = name.slice(4);
    const answer = JSON.stringify(await call(who, method, args));
    if (words.some((one) => answer.includes(one))) found.push(method);
  }
  await rest();
  return found.sort();
}

try {
  await sql('update public.feature_flags set is_on = true');
  await sql(`update public.profiles set talk_night = '{"on":false}'`);

  /* ─── kapsuła: przed otwarciem nikt, także autor i admin ─── */
  {
    const [author, other, stranger, boss] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot', 'Darek Szef');
    await friends(author, other);
    await sql('insert into public.app_admins (user_id) values ($1::uuid)', [boss]);
    const v = await venue('Bar Sekret');
    const talkId = await pair(author, other);
    const { id: capsuleId } = await ask(author, 'capsules.create', { name: 'My dwoje', personId: other, venueId: v, onReturn: true });
    const secret = `sekret${randomUUID().slice(0, 8)}`;
    const picture = await photo(author, 'capsule');
    const recording = await voice(author);
    const onceKey = randomUUID();
    const answers = [
      await ask(author, 'capsules.put', { capsuleId, onceKey, thing: { type: 'text', text: secret } }),
      await ask(author, 'capsules.put', { capsuleId, thing: { type: 'photo', photo: picture, text: `${secret} zdjęcie` } }),
      await ask(author, 'capsules.put', { capsuleId, thing: { type: 'voice', voice: recording } }),
    ];
    const words = [secret, picture.ref.split('/').at(-1), recording.ref.split('/').at(-1)];
    check('już odpowiedź na „włóż” nie oddaje tego, co wpadło do środka, i nie mówi ile', [answers.map(({ things }) => things), answers.some((one) => words.some((word) => JSON.stringify(one).includes(word)))], [[null, null, null], false]);
    check('powtórka po zgubionej odpowiedzi też nie', JSON.stringify(await ask(author, 'capsules.put', { capsuleId, onceKey, thing: { type: 'text', text: secret } })).includes(secret), false);
    check('i nie wkłada drugi raz', await number(`select count(*) from public.capsule_things where capsule_id = $1::uuid and type = 'text'`, [capsuleId]), 1);
    const thingId = (await sql(`select id from public.capsule_things where capsule_id = $1::uuid and type = 'text'`, [capsuleId]))[0].id;
    const args = { capsuleId, thingId, talkId, personId: other, venueId: v, targetId: thingId, itemId: thingId, query: secret.slice(0, 5), text: secret, town: 'pl-krakow', period: 'all' };
    const look = async (label) => {
      for (const [who, name] of [[author, 'autor'], [other, 'druga osoba'], [stranger, 'obca'], [boss, 'admin']]) {
        // `text` szukają sami, więc w odmowie nie może wrócić; w odpowiedziach też nie.
        check(`${label}: ${name} nie dostaje treści z żadnej funkcji, jaką ma telefon`, await leaks(who, { ...args, text: secret.slice(0, 5) }, words), []);
        check(`${label}: ${name} nie otworzy zdjęcia ani głosówki`, [await opens(who, picture.ref), await opens(who, recording.ref)], [false, false]);
      }
    };
    await look('zbierana');
    await ask(author, 'capsules.seal', { capsuleId });
    await look('zamknięta');
    check('admin nie zajrzy przez zgłoszenie: zamkniętej rzeczy nie da się zgłosić', await no(other, 'reports.create', { target: 'capsule_thing', targetId: thingId, reason: 'offensive' }), 'not_found');
    check('zamkniętej nie otwiera nikt bez powrotu, a obcemu nie mówi nawet, że jest', [await no(author, 'capsules.open', { capsuleId }), await no(other, 'capsules.open', { capsuleId }), await no(stranger, 'capsules.open', { capsuleId })],
      ['not_allowed: needs_tap', 'not_allowed: needs_tap', 'not_found']);
    const { data } = await ask(author, 'account.export', {});
    check('paczka z danymi mówi tylko, że coś tam jest', [data.capsules[0].mine.map(({ type, content }) => [type, content]).sort(), words.some((word) => JSON.stringify(data).includes(word))], [[['photo', null], ['text', null], ['voice', null]], false]);
    const tapped = (who, at) => sql(`insert into public.taps (user_id, venue_id, at, visit_no, cell) values ($1::uuid, $2, ${at}, 1, '')`, [who, v]);
    await tapped(other, 'now()');
    check('stuknięcie tego samego dnia to jeszcze nie powrót', await no(other, 'capsules.open', { capsuleId }), 'not_allowed: needs_tap');
    await sql(`update public.capsules set sealed_at = sealed_at - interval '3 days', created_at = created_at - interval '4 days' where id = $1::uuid`, [capsuleId]);
    check('powrót jednej osoby otwiera jej, a nie tej, która nie wróciła', [(await ask(other, 'capsules.get', { capsuleId })).state, (await ask(author, 'capsules.get', { capsuleId })).state], ['ready', 'sealed']);
    await look('gotowa, ale nieotwarta');
    await tick();
    check('wieść o powrocie dostaje tylko ta osoba i tylko raz', [(await inbox(other)).filter(({ kind }) => kind === 'capsule_ready').length, (await inbox(author)).filter(({ kind }) => kind === 'capsule_ready').length], [1, 0]);
    await tick();
    check('i nie dzwoni w kółko', (await inbox(other)).filter(({ kind }) => kind === 'capsule_ready').length, 1);
    await ask(other, 'capsules.open', { capsuleId });
    const mine = await ask(author, 'capsules.get', { capsuleId });
    check('otwarta: oboje widzą wszystko, a zdjęcie i głosówka się otwierają', [mine.things.length, await opens(author, picture.ref), await opens(other, recording.ref)], [3, true, true]);
    check('obcy i admin dalej nie', [await opens(stranger, picture.ref), await opens(boss, picture.ref), await no(boss, 'capsules.get', { capsuleId })], [false, false, 'not_found']);
    await ask(other, 'friends.block', { personId: author });
    check('po blokadzie wspólna kapsuła znika obojgu, razem z plikami', [await no(author, 'capsules.get', { capsuleId }), await no(other, 'capsules.get', { capsuleId }), await opens(other, picture.ref)], ['not_found', 'not_found', false]);
  }
  {
    const [a, b, late] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot');
    await friends(a, b, late);
    const { id: talkId } = await crew(a, [b]);
    const { id: capsuleId } = await ask(a, 'capsules.create', { name: 'Ekipa', talkId, opensOn: day(30) });
    await ask(a, 'capsules.put', { capsuleId, thing: { type: 'text', text: 'Od Ani' } });
    await ask(a, 'talks.addPeople', { talkId, personIds: [late] });
    check('kto dołączył do ekipy później, w kapsule nie jest', await no(late, 'capsules.get', { capsuleId }), 'not_found');
    check('zamyka tylko opiekun', await no(b, 'capsules.seal', { capsuleId }), 'not_allowed: role');
    await sql(`update public.capsules set closes_at = now() - interval '1 minute' where id = $1::uuid`, [capsuleId]);
    check('po terminie jest zamknięta od razu, zanim zegar zdąży', [await no(b, 'capsules.put', { capsuleId, thing: { type: 'text', text: 'Spóźnione' } }), await no(a, 'capsules.takeBack', { capsuleId })], ['not_allowed: state', 'not_allowed: state']);
    check('przed swoim dniem nie otworzy jej nikt', await no(a, 'capsules.open', { capsuleId }), 'too_soon');
    await ask(a, 'talks.removePerson', { talkId, personId: b });
    check('wyproszony z ekipy traci też jej kapsułę', await no(b, 'capsules.get', { capsuleId }), 'not_found');
    const beyond = await no(a, 'capsules.create', { name: 'Na wieki', opensOn: day(CAPSULE.years * 365 + 2) });
    check('najdłużej pięć lat', beyond, 'invalid: opensOn too_far_ahead');
  }

  /* ─── kapsuła pod palcami wielu osób naraz ─── */
  {
    const ids = await people('Ania A', 'Bartek B', 'Celina C');
    await friends(...ids);
    const [a, b, c] = ids;
    const { id: talkId } = await crew(a, [b, c]);
    const { id: capsuleId } = await ask(a, 'capsules.create', { name: 'Naraz', talkId, opensOn: day(3) });
    const put = (who, i) => call(who, 'capsules.put', { capsuleId, thing: { type: 'text', text: `${i}` } });
    const results = await together('capsule_things', times(CAPSULE.texts + 7, (i) => put(a, i)));
    check('limit rzeczy jednej osoby trzyma', codes(results), { ok: CAPSULE.texts, limit: 7 });
    await Promise.all([call(a, 'capsules.seal', { capsuleId }), ...times(6, (i) => put(i % 2 ? b : c, i)).map((one) => one())]);
    const [{ inside }] = await sql(`select count(*) filter (where t.at > c.sealed_at + interval '1 second') as inside from public.capsules c join public.capsule_things t on t.capsule_id = c.id where c.id = $1::uuid group by c.id`, [capsuleId]);
    check('po zamknięciu nic już nie wpada', [Number(inside), await no(b, 'capsules.put', { capsuleId, thing: { type: 'text', text: 'Jeszcze' } })], [0, 'not_allowed: state']);
    await sql(`update public.capsules set opens_at = now() - interval '1 minute' where id = $1::uuid`, [capsuleId]);
    const opened = await together('notifications', times(9, (i) => call(ids[i % 3], 'capsules.open', { capsuleId })));
    check('dziewięć otwarć naraz: jedno święto', [codes(opened), new Set(opened.map((one) => one.openedAt)).size, await number(`select count(*) from public.notifications where capsule_id = $1::uuid and kind = 'capsule_opened'`, [capsuleId])], [{ ok: 9 }, 1, 2]);
    const made = await together('capsules', times(CAPSULE.perPerson + 5, () => call(b, 'capsules.create', { name: 'Moja', opensOn: day(9) })));
    check('kapsuły jednej osoby: limit trzyma', codes(made), { ok: CAPSULE.perPerson, limit: 5 });
  }
  {
    // Usunięcie konta, wyjście, otwarcie i dorzucanie w tej samej chwili.
    for (let i = 0; i < 10; i++) {
      const [a, b, c] = await people('Ania A', 'Bartek B', 'Celina C');
      await friends(a, b, c);
      const { id: talkId } = await crew(a, [b, c]);
      const { id: capsuleId } = await ask(a, 'capsules.create', { name: 'Koniec', talkId, opensOn: day(3) });
      const moment = await ask(a, 'moments.add', colour('Pa'));
      for (const who of [a, b]) await ask(who, 'capsules.put', { capsuleId, thing: { type: 'text', text: 'x' } });
      const results = await Promise.all([
        call(a, 'account.delete', { confirm: true }), call(b, 'capsules.put', { capsuleId, thing: { type: 'text', text: 'y' } }), call(b, 'moments.react', { momentId: moment.id, key: 'heart' }), call(c, 'capsules.leave', { capsuleId }),
        call(b, 'capsules.get', { capsuleId }), call(c, 'moments.reply', { momentId: moment.id, text: 'Hej' }), call(b, 'talks.leave', { talkId }), call(c, 'friends.block', { personId: a }), tick(),
      ]);
      assert.equal(results[0].status, 'deleted');
      assert.equal(await number('select (select count(*) from public.capsule_things where user_id = $1::uuid) + (select count(*) from public.moments where user_id = $1::uuid) + (select count(*) from public.capsules where id = $2::uuid)', [a, capsuleId]), 0);
    }
    check('usunięcie konta, wyjście i dorzucanie naraz nie zakleszczają nikogo, a kapsuła bez ludzi znika', true, true);
  }

  /* ─── relacje ─── */
  {
    const [author, friend, hidden, stranger, boss] = await people('Ania Lis', 'Bartek Wilk', 'Celina Kot', 'Darek Obcy', 'Ela Szef');
    await friends(author, friend, hidden);
    await sql('insert into public.app_admins (user_id) values ($1::uuid)', [boss]);
    const v = await venue('Bar Relacja');
    const secret = `relacja${randomUUID().slice(0, 8)}`;
    const picture = await photo(author, 'moment');
    await ask(author, 'moments.setHidden', { personId: hidden, hidden: true });
    const { id: momentId } = await ask(author, 'moments.add', { photo: picture, text: secret, venueId: v });
    const words = [secret, picture.ref.split('/').at(-1)];
    const args = { momentId, personId: author, venueId: v, talkId: randomUUID(), targetId: momentId, query: secret.slice(0, 6), text: secret.slice(0, 6), period: 'all' };
    check('znajomy ją widzi: na swojej liście, na stronie autora i na karcie lokalu', await leaks(friend, args, words), ['friends_page', 'moments_at', 'moments_circles']);
    for (const [who, name] of [[hidden, 'ukryta osoba'], [stranger, 'obcy'], [boss, 'admin']]) {
      check(`${name}: żadna funkcja jej nie oddaje, pliku nie otworzy, nie odpowie i nie zgłosi`, [await leaks(who, args, words), await opens(who, picture.ref), await no(who, 'moments.reply', { momentId, text: 'Hej' }), await no(who, 'moments.react', { momentId, key: 'heart' }), await no(who, 'moments.seenBy', { momentId }), await no(who, 'reports.create', { target: 'moment', targetId: momentId, reason: 'spam' })],
        [[], false, 'not_found', 'not_found', 'not_found', 'not_found']);
    }
    await ask(hidden, 'moments.seen', { momentIds: [momentId] });
    check('„widziałem” od kogoś, kto nie widzi, niczego nie zapisuje', (await ask(author, 'moments.seenBy', { momentId })).people, []);
    await ask(author, 'talks.openPair', { personId: hidden });
    check('ukryta osoba nie dowiaduje się, że jest ukryta', JSON.stringify([await ask(hidden, 'friends.page', { personId: author }), await ask(hidden, 'moments.circles', {}), await inbox(hidden)]).includes('hidden'), false);
    await ask(friend, 'moments.reply', { momentId, text: 'Super' });
    const { talkId } = await ask(friend, 'friends.page', { personId: author });
    const quote = async (who) => (await ask(who, 'talks.messages', { talkId })).items[0].content;
    check('odpowiedź cytuje ją w rozmowie dwojga', [(await quote(friend)).moment.text, (await quote(author)).moment.mine], [secret, true]);
    const { cursor } = await ask(friend, 'talks.sync', { talkId });
    await ask(author, 'moments.hideFrom', { momentId, personIds: [friend] });
    const news = await ask(friend, 'talks.sync', { talkId, since: cursor });
    check('ukryta później znika temu znajomemu także z cytatu, i telefon dowiaduje się o tym sam', [(await quote(friend)).moment.gone, news.messages.length, words.some((word) => JSON.stringify(news).includes(word)), await opens(friend, picture.ref)], [true, 1, false, false]);
    check('a jego własne słowa zostają', (await quote(friend)).text, 'Super');
    await ask(author, 'moments.hideFrom', { momentId, personIds: [] });
    await ask(friend, 'friends.remove', { personId: author });
    check('kto przestał być znajomym, nie widzi jej od tej chwili', [await leaks(friend, args, words), await opens(friend, picture.ref)], [[], false]);
    await friends(author, friend);
    await sql(`update public.moments set until = now() - interval '1 second' where id = $1::uuid`, [momentId]);
    check('po dobie nie widzi jej nikt, także autor, zanim zegar zdąży posprzątać; paczka z danymi mówi prawdę, że jeszcze leży',
      [await leaks(friend, args, words), await leaks(author, { ...args, personId: friend }, words), await opens(author, picture.ref)], [[], ['account_export'], false]);
    await tick();
    check('a zegar kasuje ją z bazy do ostatniego słowa', await traces(secret), []);
  }
  {
    const [author, friend] = await people('Ania Lis', 'Bartek Wilk');
    await friends(author, friend);
    const sent = await together('moments', times(MOMENT.perDay + 5, (i) => call(author, 'moments.add', colour(String(i)))));
    check('relacje na dobę: limit trzyma', codes(sent), { ok: MOMENT.perDay, limit: 5 });
    const [{ id: momentId }] = sent.filter((one) => one.id);
    await ask(author, 'moments.remove', { momentId });
    check('usunięcie nie daje miejsca na następną', await no(author, 'moments.add', colour('Jeszcze')), 'limit: moments');
    const other = sent.filter((one) => one.id)[1].id;
    const onceKey = randomUUID();
    const replies = await together('room_messages', times(6, () => call(friend, 'moments.reply', { momentId: other, text: 'Hej', onceKey })));
    check('sześć razy ta sama odpowiedź to jedna wiadomość', [codes(replies), new Set(replies.map(({ messageId }) => messageId)).size], [{ ok: 6 }, 1]);
    const hearts = await together('room_messages', times(6, (i) => call(friend, 'moments.react', { momentId: other, key: i % 2 ? 'heart' : 'wow' })));
    check('reakcje w kółko: jedna wiadomość, a autor nie dostaje serii dzwonków', [codes(hearts), await number(`select count(*) from public.room_messages where user_id = $1::uuid and type = 'moment' and data ->> 'reaction' is not null`, [friend])], [{ ok: 6 }, 1]);
    const thief = (await people('Ela Obca'))[0];
    const mine = await photo(author, 'moment');
    check('cudzego pliku nie da się podpiąć pod swoją relację', await no(thief, 'moments.add', { photo: mine }), 'invalid: photo.ref unknown');
  }

  /* ─── grupy ─── */
  {
    const [lead, member, thief, other] = await people('Ania Lis', 'Bartek Wilk', 'Celina Obca', 'Darek Obcy');
    await friends(lead, member);
    await sql(`update public.profiles set created_at = now() - interval '30 days' where id in ($1::uuid, $2::uuid)`, [lead, member]);
    const secret = `grupa${randomUUID().slice(0, 8)}`;
    const { id: talkId, code } = await crew(lead, [member], 'Szachy w parku');
    await say(member, talkId, secret);
    const args = { talkId, groupId: talkId, roomId: talkId, personId: lead, query: secret.slice(0, 5), text: 'szachy', town: 'pl-krakow' };
    check('zamkniętej ekipy nie ma w miejscowości, a prośba o nią nie mówi, że istnieje', [(await ask(thief, 'groups.list', {})).items, await no(thief, 'groups.ask', { groupId: talkId })], [[], 'not_found']);
    await ask(lead, 'groups.publish', { talkId, topic: 'games', about: 'W niedziele', town: 'pl-krakow' });
    const [seen] = (await ask(thief, 'groups.list', {})).items;
    check('miejscowość widzi nazwę i liczbę osób, a nie to, kto w niej jest, ani kod wejścia', [seen.name, seen.members, [code, 'Ania', 'Bartek', lead, member].filter((word) => JSON.stringify(seen).includes(word))], ['Szachy w parku', 2, []]);
    check('rozmowa zostaje za drzwiami: żadna funkcja nie oddaje obcemu jej słów, kodu ani ludzi', await leaks(thief, args, [secret, code, member]), []);
    await ask(thief, 'groups.ask', { groupId: talkId, text: 'Wpuść' });
    check('sama prośba nie otwiera nic', [await no(thief, 'talks.get', { talkId }), await leaks(thief, args, [secret, code, member])], ['not_found', []]);
    const [{ id: askId }] = await ask(lead, 'groups.asks', {});
    check('decyduje tylko prowadzący, nikt nie wpuści się sam', [await no(thief, 'groups.answer', { askId, accept: true }), await no(member, 'groups.answer', { askId, accept: true }), await ask(member, 'groups.asks', {}), await ask(thief, 'groups.asks', {})], ['not_found', 'not_found', [], []]);
    const before = JSON.stringify([await ask(thief, 'groups.list', {}), await inbox(thief)]);
    await ask(lead, 'groups.answer', { askId, accept: false });
    check('odmowy nie widać: te same odpowiedzi co przed nią', JSON.stringify([await ask(thief, 'groups.list', {}), await inbox(thief)]), before);
    await ask(thief, 'groups.cancelAsk', { groupId: talkId });
    await ask(thief, 'groups.ask', { groupId: talkId, text: 'Jeszcze raz' });
    check('cofnięta i wysłana znowu nie wraca do prowadzącego i nie dzwoni', [await ask(lead, 'groups.asks', {}), (await inbox(lead)).filter(({ kind }) => kind === 'group_ask').length], [[], 1]);
    await ask(other, 'groups.ask', { groupId: talkId, text: `${secret} prośba` });
    await ask(lead, 'friends.block', { personId: other });
    check('zablokowany nie widzi grupy, a jego prośba i wpis o niej znikają', [(await ask(other, 'groups.list', {})).items, await no(other, 'groups.ask', { groupId: talkId }), await traces(`${secret} prośba`)], [[], 'not_found', []]);
    const young = await people('Franek Nowy');
    const { id: fresh } = await crew(young[0], []);
    check('konto z dzisiaj nie pokaże się całej miejscowości', await no(young[0], 'groups.publish', { talkId: fresh, topic: 'games', town: 'pl-krakow' }), 'too_soon');
    await ask(lead, 'talks.leave', { talkId });
    check('gdy prowadzący wychodzi, prośby decyduje następny', (await ask(member, 'groups.list', {})).mine[0].open.my, 'lead');
  }
  {
    const [lead, ...crowd] = await people('Ania Lis', ...Array.from({ length: 9 }, (_, i) => `Osoba ${i}`));
    await sql(`update public.profiles set created_at = now() - interval '30 days' where id = $1::uuid`, [lead]);
    const made = [];
    for (let i = 0; i < GROUP.perPerson + 3; i++) made.push((await crew(lead, [], `Grupa ${i}`)).id);
    const shown = await together('open_groups', made.map((talkId) => () => call(lead, 'groups.publish', { talkId, topic: 'games', town: 'pl-krakow' })));
    check('grupy jednej osoby: limit trzyma', codes(shown), { ok: GROUP.perPerson, limit: 3 });
    const groupId = shown.find((one) => one.id).id;
    // Zostają trzy miejsca, a prowadzący wpuszcza naraz dziewięć osób.
    await sql(`with extra as (insert into auth.users (id, email, raw_user_meta_data) select gen_random_uuid(), gen_random_uuid() || '@test.pl', '{"full_name":"Tłum"}' from generate_series(1, $2::int) returning id)
      insert into public.room_members (room_id, user_id) select $1::uuid, id from extra`, [groupId, TALK.crewMembers - 4]).catch(async () => {
      const extra = await people(...Array.from({ length: TALK.crewMembers - 4 }, (_, i) => `Tłum ${i}`));
      await sql('insert into public.room_members (room_id, user_id) select $1::uuid, x from unnest($2::uuid[]) x', [groupId, `{${extra.join(',')}}`]);
    });
    for (const who of crowd) await ask(who, 'groups.ask', { groupId });
    const waiting = await ask(lead, 'groups.asks', { groupId });
    const let_in = await together('room_members', waiting.map(({ id }) => () => call(lead, 'groups.answer', { askId: id, accept: true })));
    check('dziewięć zgód naraz na trzy miejsca: wchodzą trzy osoby', [codes(let_in), await number('select count(*) from public.room_members where room_id = $1::uuid', [groupId])], [{ ok: 3, full: 6 }, TALK.crewMembers]);
  }

  /* ─── kto gdzie jest ─── */
  {
    const [a, b, stranger] = await people('Ania Lis', 'Bartek Wilk', 'Celina Obca');
    await friends(a, b);
    await sql(`update public.profiles set talk_night = '{"on":false}'`);
    const v = await venue('Bar Tutaj');
    const talkId = await pair(a, b);
    await say(a, talkId, { type: 'here', point: { lat: 50.061234, lng: 19.945678 } });
    check('punkt na ulicy nie trafia na mapę ani na stronę znajomego', [await ask(b, 'friends.map', {}), (await ask(b, 'friends.page', { personId: a })).here], [[], null]);
    check('„jestem tu” w lokalu mówi tylko ten, kto tam stuknął', await no(a, 'talks.send', { talkId, content: { type: 'here', venueId: v } }), 'not_allowed: needs_tap');
    await sql(`insert into public.taps (user_id, venue_id, visit_no, cell) values ($1::uuid, $2, 1, '')`, [a, v]);
    await say(a, talkId, { type: 'here', venueId: v });
    check('lokal trafia, ale tylko do znajomego', [(await ask(b, 'friends.map', {})).map(({ venue: at, people: who }) => [at.id, who.length]), await ask(stranger, 'friends.map', {}), await no(stranger, 'friends.page', { personId: a })], [[[v, 1]], [], 'not_found']);
    await ask(a, 'friends.endHere', {});
    check('koniec „jestem tu” zdejmuje z mapy od razu', await ask(b, 'friends.map', {}), []);
  }

  /* ─── konto znika ─── */
  {
    const [a, b] = await people('Ania Lis', 'Bartek Wilk');
    await friends(a, b);
    await sql(`update public.profiles set created_at = now() - interval '30 days' where id = $1::uuid`, [a]);
    const secret = `slad${randomUUID().slice(0, 8)}`;
    const picture = await photo(a, 'capsule');
    const shot = await photo(a, 'moment');
    const { id: capsuleId } = await ask(a, 'capsules.create', { name: 'Wspólna', personId: b, opensOn: day(5) });
    await ask(a, 'capsules.put', { capsuleId, thing: { type: 'photo', photo: picture, text: secret } });
    await ask(b, 'capsules.put', { capsuleId, thing: { type: 'text', text: 'Bartka zostaje' } });
    await ask(a, 'moments.add', { photo: shot, text: secret });
    const mine = await ask(b, 'moments.add', colour('Bartka'));
    await ask(a, 'moments.reply', { momentId: mine.id, text: secret });
    const { id: talkId } = await crew(a, [b]);
    await ask(a, 'groups.publish', { talkId, topic: 'games', about: secret, town: 'pl-krakow' });
    await ask(a, 'account.delete', { confirm: true });
    // Opis grupy należy do ekipy: prowadzi ją teraz druga osoba.
    check('po usunięciu konta nie zostaje ani słowo, ani plik', [(await traces(secret)).filter((table) => table !== 'open_groups'), await opens(b, picture.ref), await opens(b, shot.ref)], [[], false, false]);
    check('kapsuła drugiej osoby zostaje przy niej i dalej ma opiekuna', [(await ask(b, 'capsules.get', { capsuleId })).people.length, (await ask(b, 'capsules.get', { capsuleId })).mine], [1, true]);
    check('nie ma jej też na liście „kto widział”', (await ask(b, 'moments.seenBy', { momentId: mine.id })).people, []);
  }
} finally {
  await close();
}
