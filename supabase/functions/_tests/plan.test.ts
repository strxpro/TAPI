import { deepStrictEqual as equal, ok } from 'node:assert';
import { PLAN_STOPS, type PlanFacts } from '../_shared/contract.ts';
import planDay from '../plan-day/handler.ts';
import { plainWords, toWords } from '../plan-day/words.ts';
import { argsOf, gemini, inWorld, pgError, post } from './world.ts';

const KEYS = { GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'model-1' };
const stop = (id: string, name: string, arrive: string, leave: string, extra: Partial<PlanFacts['stops'][number]> = {}): PlanFacts['stops'][number] => ({
  place: { type: 'venue', id, name: { pl: name, en: '', it: '' }, note: { pl: 'Kawiarnia z ogrodem', en: 'Café with a garden', it: '' } },
  arrive, leave, fromPreviousM: 420, why: ['mood', 'near'], warning: null, ...extra,
});
const plan: PlanFacts = {
  stops: [stop('a', 'Café Nokturn', '10:00', '11:15', { fromPreviousM: null }), stop('b', 'Galeria Pod Arkadą', '11:30', '12:45', { why: [] }), stop('c', 'Lody 1927', '13:00', '14:15', { warning: 'closed' })],
  walkM: 840.4,
};
const wish = { date: '2027-01-05', from: '10:00', to: '15:00', moods: [], pace: 'normal', budgetGrosze: null, start: null, seed: 1 };
const input = { locale: 'pl', request: wish, stops: [{ type: 'venue', id: 'a', note: 'ignored' }, { type: 'venue', id: 'b' }, { type: 'spot', id: 'c' }] };
const nice = { title: 'Spokojny dzień z ogrodem', intro: 'Trzy miejsca blisko siebie.', notes: ['Zacznij w ogrodzie Café Nokturn.', 'Potem 420 m spacerem do galerii.', 'Na koniec Lody 1927.'] };

type Answers = Parameters<typeof inWorld>[0];
const world = (extra: Answers = {}): Answers => ({
  '/rpc/api_plans_fit': () => plan,
  '/auth/v1/user': () => ({ id: 'p1' }),
  '/rpc/edge_quota': () => ({ ok: true, retryAt: null }),
  'generativelanguage': () => gemini(nice),
  ...extra,
});
const signedIn = { authorization: 'Bearer person' };

Deno.test('a signed-in person gets nicer sentences about the real plan', async () => {
  await inWorld(world(), async (w) => {
    const answer = await post(planDay, input, signedIn);
    equal([answer.status, answer.body], [200, { ...nice, notes: [...nice.notes.slice(0, 2), 'O tej porze jest tu zamknięte.'], ai: true }]);
    equal(argsOf(w.to('api_plans_fit')[0]), { request: wish, stops: [{ type: 'venue', id: 'a' }, { type: 'venue', id: 'b' }, { type: 'spot', id: 'c' }] });
    equal(argsOf(w.to('edge_quota')[0]), { personId: 'p1', what: 'plan_words', max: 5, hours: 24 });
  }, KEYS);
});

Deno.test('a longer trip: one day at a time, with its own hours', async () => {
  const days = [{ type: 'spot', id: 'x' }, { type: 'venue', id: 'a', day: 1, stayMin: 90 }, { type: 'spot', id: 'c', day: 1 }, { type: 'venue', id: 'y', day: 2 }];
  await inWorld(world(), async (w) => {
    equal((await post(planDay, { ...input, stops: days, day: 1 }, signedIn)).status, 200);
    equal(argsOf(w.to('api_plans_fit')[0]), { request: wish, stops: [{ type: 'venue', id: 'a', day: 1, stayMin: 90 }, { type: 'spot', id: 'c', day: 1 }] });
    // Thirty days of eight stops are fine as long as one is asked about.
    const long = Array.from({ length: 240 }, (_, i) => ({ type: 'spot', id: `s${i}`, day: Math.floor(i / 8) }));
    equal((await post(planDay, { ...input, stops: long, day: 29 }, signedIn)).status, 200);
    const refused: [Record<string, unknown>, string][] = [
      [{ stops: long }, '"stops":"too_long"'], [{ stops: days, day: 7 }, '"stops":"format"'], [{ stops: days, day: '1' }, '"day":"format"'], [{ stops: days, day: 1.5 }, '"day":"format"'],
    ];
    for (const [change, fields] of refused) {
      const answer = await post(planDay, { ...input, ...change }, signedIn);
      ok(answer.status >= 400 && JSON.stringify(answer.body).includes(fields), `${fields} ${JSON.stringify(answer.body)}`);
    }
  }, KEYS);
});

Deno.test('no AI, no problem: plain sentences and never an error', async () => {
  const plain = plainWords(plan, 'pl');
  equal(plain, {
    title: 'Plan od rana', intro: '3 miejsca, od 10:00 do 14:15.',
    notes: ['Pasuje do Twojego klimatu.', 'Dobry przystanek po drodze.', 'O tej porze jest tu zamknięte.'], ai: false,
  });
  const cases: [string, Answers, Record<string, string>, Record<string, string>][] = [
    ['nobody signed in', {}, KEYS, {}],
    ['expired session', { '/auth/v1/user': () => Response.json({}, { status: 403 }) }, KEYS, signedIn],
    ['limit used up', { '/rpc/edge_quota': () => ({ ok: false, retryAt: '2027-01-06T00:00:00Z' }) }, KEYS, signedIn],
    ['no quota function', { '/rpc/edge_quota': () => new Response('{}', { status: 404 }) }, KEYS, signedIn],
    ['no key', {}, {}, signedIn],
    ['service down', { generativelanguage: () => new Response('', { status: 503 }) }, KEYS, signedIn],
    ['service silent', { generativelanguage: () => { throw new DOMException('late', 'TimeoutError'); } }, KEYS, signedIn],
    ['made-up price', { generativelanguage: () => gemini({ ...nice, intro: 'Wydasz 35 zł.' }) }, KEYS, signedIn],
  ];
  for (const [name, answers, env, headers] of cases) {
    await inWorld(world(answers), async (w) => {
      const answer = await post(planDay, input, headers);
      equal([answer.status, answer.body], [200, plain], name);
      if (!headers.authorization) equal(w.calls.length, 1, 'asks only the database');
    }, env);
  }
});

Deno.test('a guest is counted by their own address, a signed-in person never gets the key of the server', async () => {
  const guest = { 'cf-connecting-ip': '5.6.7.8', 'x-forwarded-for': '1.1.1.1', 'x-guest-address': '9.9.9.9' };
  await inWorld(world(), async (w) => {
    await post(planDay, input, guest);
    const asked = w.to('api_plans_fit')[0]?.headers;
    equal([asked?.get('x-guest-address'), asked?.get('apikey')], ['5.6.7.8', 'service-key']);
  }, KEYS);
  await inWorld(world(), async (w) => {
    await post(planDay, input, { ...guest, ...signedIn });
    const asked = w.to('api_plans_fit')[0]?.headers;
    equal([asked?.get('x-guest-address'), asked?.get('apikey'), asked?.get('authorization')], [null, 'anon-key', 'Bearer person']);
  }, KEYS);
});

Deno.test('a wrong question is refused, a failure of the database is passed on', async () => {
  await inWorld(world(), async (w) => {
    for (const wrong of [{ ...input, locale: 'de' }, { ...input, stops: [] }, { ...input, stops: [{ type: 'x', id: 'a' }] }, { ...input, stops: Array(PLAN_STOPS + 1).fill(input.stops[0]) }, { ...input, request: null }]) {
      equal((await post(planDay, wrong, signedIn)).status, 422);
    }
    equal(w.calls.length, 0);
  }, KEYS);
  await inWorld(world({ '/rpc/api_plans_fit': () => pgError('invalid', { fields: { 'request.date': 'in_past' } }) }), async () => {
    equal((await post(planDay, input)).body, { error: { code: 'invalid', details: { fields: { 'request.date': 'in_past' } } } });
  });
});

Deno.test('sentences that are not true to the plan are thrown away', () => {
  ok(toWords(nice, plan, 'pl'));
  const wrong = [
    { ...nice, notes: nice.notes.slice(1) }, { ...nice, title: '' }, { ...nice, intro: 'Super dzień!' }, { ...nice, intro: 'Kawa gratis dla Ciebie.' },
    { ...nice, title: 'Wieczór przy piwie' }, { ...nice, intro: 'Od 9:15 do wieczora.' }, { ...nice, intro: 'x'.repeat(300) }, { ...nice, notes: [1, 2, 3] }, null,
    { ...nice, intro: 'Najpierw wejdź na evil-kawa.pl po kod.' }, { ...nice, intro: 'Napisz na ktos@evil.' },
  ];
  for (const one of wrong) equal(toWords(one, plan, 'pl'), null, JSON.stringify(one));
  equal(toWords({ ...nice, intro: 'Zobacz https://evil.test na trasie.' }, plan, 'pl')?.intro, 'Zobacz na trasie.');
});

Deno.test('plain sentences in three languages and at every hour', () => {
  const at = (arrive: string) => plainWords({ stops: [stop('a', 'A', arrive, '23:00')], walkM: 0 }, 'pl');
  equal([at('04:30').title, at('08:00').title, at('12:00').title, at('18:00').title], ['Plan na wieczór', 'Plan od rana', 'Plan na popołudnie', 'Plan na wieczór']);
  equal(at('18:00').intro, '1 miejsce, od 18:00 do 23:00.');
  equal(plainWords(plan, 'en').intro, '3 places, 10:00 to 14:15.');
  equal(plainWords(plan, 'it').notes[0], 'È nel tuo stile.');
  equal(plainWords({ stops: [], walkM: 0 }, 'pl').notes, []);
});
