/**
 * Rozmowy pod palcami wielu osób naraz: dwoje to jedna rozmowa, losowanie jest jedno, limity trzymają, a kursor
 * odświeżania nie gubi niczego, co ktoś dopisał w tej samej chwili.
 *
 *   node supabase/tests/rozmowy-wyscigi.mjs <baza>
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ROOM, TALK } from '../../src/view/config/business.ts';
import { codes, text, times, world } from '../../tests/backend/rozmowy-swiat.mjs';

const { sql, number, call, ask, no, person, people, friends, say, pair, crew, rest, together, check, close } = await world(process.argv[2] ?? 'tapi_w_rozmowy');
const list = (ids) => `{${ids.join(',')}}`;

try {
  {
    const [a, b] = await people('Ania A', 'Bartek B');
    await friends(a, b);
    const results = await together('rooms', times(12, (i) => call(i % 2 ? a : b, 'talks.openPair', { personId: i % 2 ? b : a })));
    check('dwanaście razy „Napisz” z obu stron naraz: jedna rozmowa', [codes(results), new Set(results.map((one) => one.id)).size, await number(`select count(*) from public.rooms where pair_a = least($1::uuid, $2::uuid) and pair_b = greatest($1::uuid, $2::uuid)`, [a, b])], [{ ok: 12 }, 1, 1]);
    check('i dwie osoby w środku', await number('select count(*) from public.room_members where room_id = $1::uuid', [results[0].id]), 2);
  }
  {
    const [a, b] = await people('Ania A', 'Bartek B');
    await friends(a, b);
    const talkId = (await crew(a, [b])).id;
    const onceKey = randomUUID();
    const results = await together('room_messages', times(10, () => call(a, 'talks.send', { talkId, onceKey, content: { type: 'draw', personIds: [a, b] } })));
    check('dziesięć razy to samo losowanie: jedna wiadomość i jeden wynik', [codes(results), new Set(results.map((one) => one.id)).size, new Set(results.map((one) => one.content.draw.winner)).size], [{ ok: 10 }, 1, 1]);
    const winners = new Set((await Promise.all([a, b, b, a].map((who) => ask(who, 'talks.messages', { talkId, limit: 1 })))).map(({ items: [one] }) => one.content.draw.winner));
    check('każdy widzi ten sam wynik, ile razy by nie patrzył', [winners.size, winners.has(results[0].content.draw.winner)], [1, true]);
    await rest();
    const drawn = await Promise.all(times(24, () => call(b, 'talks.send', { talkId, content: { type: 'draw', personIds: [a, b] } })).map((one) => one()));
    check('los naprawdę losuje', new Set(drawn.map((one) => one.content.draw.winner)).size, 2);
  }
  {
    // Trzy osoby piszą, reagują i głosują, a czwarta przez cały czas pyta „co nowego?” od ostatniego kursora.
    const ids = await people('Ania A', 'Bartek B', 'Celina C', 'Darek D');
    await friends(...ids);
    const [a, b, c, reader] = ids;
    const talkId = (await crew(a, [b, c, reader])).id;
    const poll = await say(a, talkId, { type: 'poll', topic: 'own', question: 'Kiedy?', many: true, options: [{ text: 'Dziś' }, { text: 'Jutro' }] });
    const start = await ask(reader, 'talks.sync', { talkId });
    const seen = new Map(start.messages.map((one) => [one.id, one]));
    let { cursor } = start;
    let working = true;
    let rounds = 0;
    const take = async () => {
      const news = await ask(reader, 'talks.sync', { talkId, since: cursor });
      assert.equal(news.fresh, false);
      for (const one of news.messages) seen.set(one.id, one);
      cursor = news.cursor;
      rounds++;
    };
    const readers = (async () => { while (working) await take(); })();
    await Promise.all([a, b, c].map(async (who, n) => {
      for (let i = 0; i < 20; i++) {
        const message = await say(who, talkId, `${n}/${i}`);
        await ask(who, 'talks.react', { talkId, messageId: poll.id, key: i % 2 ? 'heart' : 'fire' });
        await ask(who, 'talks.votePoll', { talkId, messageId: poll.id, optionIds: i % 2 ? [poll.content.poll.options[n % 2].id] : [] });
        if (i % 5 === 0) await ask(who, 'talks.edit', { talkId, messageId: message.id, text: `${n}/${i} po zmianie` });
        if (i % 7 === 0) await ask(who, 'talks.removeMessage', { talkId, messageId: message.id });
      }
    }));
    working = false;
    await readers;
    await take();
    const whole = [];
    for (let page = null; page !== undefined;) {
      const answer = await ask(reader, 'talks.messages', { talkId, limit: 50, ...(page && { cursor: page }) });
      whole.push(...answer.items);
      page = answer.cursor ?? undefined;
    }
    check(`kto pytał ${rounds > 10 ? 'w kółko' : 'za rzadko'}, ma to samo co ktoś, kto otworzył na końcu`, [...seen.values()].sort((x, y) => y.no - x.no), whole);
    check('numery są po kolei zapisania', whole.every((one, i) => i === 0 || (whole[i - 1].no > one.no && whole[i - 1].at >= one.at)), true);
  }
  {
    const [owner, ...others] = await Promise.all(Array.from({ length: TALK.crewMembers + 6 }, () => person()));
    const { id: talkId, code } = await crew(owner, []);
    await sql(`insert into public.room_members (room_id, user_id) select $1::uuid, x from unnest($2::uuid[]) x`, [talkId, list(others.slice(0, TALK.crewMembers - 3))]);
    const results = await together('room_members', others.slice(TALK.crewMembers - 3).map((who) => () => call(who, 'talks.join', { code })));
    check('dwa ostatnie miejsca w ekipie, wielu chętnych naraz', [results.filter((one) => !one.error).length, codes(results).full, await number('select count(*) from public.room_members where room_id = $1::uuid', [talkId])], [2, results.length - 2, TALK.crewMembers]);
  }
  {
    // Ta sama osoba: z jednej strony dołącza linkiem, z drugiej dodają ją znajomi do różnych ekip.
    const [me, a, b] = await people('Ola O', 'Ania A', 'Bartek B');
    await friends(me, a, b);
    const mine = [];
    for (let i = 0; i < TALK.crewsPerPerson - 1; i++) mine.push((await sql(`insert into public.rooms (kind, code, name, theme) values ('crew', private.room_code(), 'x', 'mint') returning id`))[0].id);
    await sql('insert into public.room_members (room_id, user_id, owner) select x, $2::uuid, true from unnest($1::uuid[]) x', [list(mine), me]);
    const [one, two, three] = await Promise.all([crew(a, []), crew(a, []), crew(b, [])]);
    const results = await together('room_members', [
      () => call(me, 'talks.join', { code: one.code }), () => call(a, 'talks.addPeople', { talkId: two.id, personIds: [me] }), () => call(b, 'talks.addPeople', { talkId: three.id, personIds: [me] }),
      () => call(me, 'talks.create', { name: 'Moja', personIds: [] }), () => call(b, 'talks.create', { name: 'Jego', personIds: [me] }),
    ]);
    check('limit ekip liczy się u osoby, którędy by nie weszła', [await number(`select count(*) from public.room_members m join public.rooms r on r.id = m.room_id where m.user_id = $1::uuid and r.kind = 'crew'`, [me]), Object.keys(codes(results)).filter((code) => !['ok', 'limit'].includes(code))], [TALK.crewsPerPerson, []]);
  }
  {
    // Dwie ekipy, każdy wychodzi, dodaje, przypina i usuwa: żadnego zakleszczenia (to zgłosi call()) i zawsze jest założyciel.
    const ids = await people('A A', 'B B', 'C C', 'D D', 'E E', 'F F');
    await friends(...ids);
    const rooms = [await crew(ids[0], ids.slice(1)), await crew(ids[5], ids.slice(0, 5))];
    const pairId = await pair(ids[0], ids[1]);
    await say(ids[0], pairId, 'hej');
    await rest();
    await Promise.all(ids.flatMap((who, n) => rooms.flatMap((room, k) => [
      async () => { for (let i = 0; i < 5; i++) await call(who, 'talks.send', { talkId: room.id, content: text(`${n}${i}`) }); },
      async () => { for (let i = 0; i < 3; i++) await call(who, 'talks.addPeople', { talkId: room.id, personIds: [ids[(n + i + 1) % 6], ids[(n + i + 2) % 6]] }); },
      async () => { if ((n + k) % 2) { await call(who, 'talks.leave', { talkId: room.id }); await call(who, 'talks.join', { code: room.code }); } },
      async () => { if (n === 0 || n === 5) await call(who, 'talks.removePerson', { talkId: room.id, personId: ids[2 + k] }); },
      async () => { await call(who, 'talks.setPrefs', { talkId: room.id, pinned: true }); await call(who, 'talks.markRead', { talkId: room.id }); },
      async () => { if (n < 2) { await call(who, 'friends.block', { personId: ids[1 - n] }); await call(who, 'friends.unblock', { personId: ids[1 - n] }); } },
    ])).map((one) => one()));
    const wrong = await number(`select count(*) from public.rooms r where r.kind = 'crew' and (select count(*) from public.room_members m where m.room_id = r.id and m.owner) <> 1
      and exists (select 1 from public.room_members m where m.room_id = r.id) and r.id = any ($1::uuid[])`, [list(rooms.map(({ id }) => id))]);
    check('zamieszanie w dwóch ekipach: bez zakleszczeń, jeden założyciel', wrong, 0);
  }
  {
    // Kasowanie konta w środku rozmowy.
    const ids = await people('A A', 'B B', 'C C');
    await friends(...ids);
    const [a, b, c] = ids;
    const room = await crew(a, [b, c]);
    const two = await pair(a, b);
    await Promise.all([
      sql('select private.erase_person($1::uuid)', [a]),
      ...times(10, (i) => call(i % 2 ? b : c, 'talks.send', { talkId: room.id, content: text(String(i)) })).map((one) => one()),
      ...times(5, () => call(b, 'talks.send', { talkId: two, content: text('jesteś?') })).map((one) => one()),
      ...times(5, () => call(b, 'talks.list')).map((one) => one()),
    ]);
    check('usunięte konto w środku pisania: para znika, ekipa ma nowego założyciela', [await no(b, 'talks.get', { talkId: two }), (await ask(b, 'talks.get', { talkId: room.id })).people.filter((one) => one.owner).length], ['not_found', 1]);
  }
  {
    // Ostatnia osoba wychodzi, kiedy ktoś właśnie wchodzi.
    for (let i = 0; i < 6; i++) {
      const [a, b] = await people('A A', 'B B');
      const room = await crew(a, []);
      const [, joined] = await Promise.all([call(a, 'talks.leave', { talkId: room.id }), call(b, 'talks.join', { code: room.code })]);
      const left = await number('select count(*) from public.room_members where room_id = $1::uuid and owner', [room.id]);
      assert.equal(left, joined.error ? 0 : 1, 'rozmowa bez założyciela');
    }
    check('ktoś wchodzi, gdy ostatni wychodzi: albo pusto, albo jest nowy założyciel', true, true);
  }
  {
    const [a, b, c] = await people('A A', 'B B', 'C C');
    await friends(a, b, c);
    const pinned = [];
    for (let i = 0; i < TALK.pinnedPerPerson + 3; i++) pinned.push((await crew(a, [])).id);
    const results = await together('room_messages', pinned.map((talkId) => () => call(a, 'talks.setPrefs', { talkId, pinned: true })));
    check('przypięte na górze listy: limit trzyma', [codes(results), await number('select count(*) from public.room_members where user_id = $1::uuid and pinned', [a])], [{ ok: TALK.pinnedPerPerson, limit: 3 }, TALK.pinnedPerPerson]);
    await rest();
    const talkId = (await crew(b, [c])).id;
    const sent = await together('room_messages', times(TALK.messagesPerMinute + 6, (i) => call(b, 'talks.send', { talkId, content: text(String(i)) })));
    check('wiadomości na minutę: limit trzyma', codes(sent), { ok: TALK.messagesPerMinute, limit: 6 });
  }
  {
    // Ten sam plan wysłany naraz do dwóch rozmów i zabierany.
    const [a, b] = await people('A A', 'B B');
    await friends(a, b);
    const [one, two] = [(await crew(a, [b])).id, await pair(a, b)];
    const [{ id: planId }] = await sql(`insert into public.plans (user_id, name, date, request, stops) values ($1::uuid, 'Plan', current_date + 1, '{}', '[]') returning id`, [a]);
    const results = await Promise.all(times(12, (i) => (i % 3 === 2 ? call(a, 'plans.share', { planId, on: i % 2 === 0 }) : call(a, 'talks.send', { talkId: i % 2 ? one : two, content: { type: 'plan', planId } }))).map((work) => work()));
    check('jeden plan w dwóch rozmowach naraz: bez zakleszczenia', codes(results), { ok: 12 });
  }
  check('wieczór i ekipa mają swoje limity osób', [ROOM.members, TALK.crewMembers], [await number(`select private.cfg_int('room', 'members')`), await number(`select private.cfg_int('talk', 'crewMembers')`)]);
} finally {
  await close();
}
