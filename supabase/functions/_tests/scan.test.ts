import { deepStrictEqual as equal, ok } from 'node:assert';
import scan, { fileType, pagesOf } from '../biz-menu-scan/handler.ts';
import { grosze, RULES, toDraft } from '../biz-menu-scan/draft.ts';
import { argsOf, gemini, inWorld, pgError, post, type World } from './world.ts';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const KEYS = { GEMINI_API_KEY: 'g-key', GEMINI_MODEL: 'model-1' };
const item = (name: string, price: string, extra = {}) => ({ name, note: '', price, alcohol: false, ...extra });
const card = { sections: [{ name: 'Kawa', items: [item('Espresso', '9 zł'), item('Latte', '16,50', { note: 'mleko owsiane +3' })] }] };
const l10n = (pl: string) => ({ pl, en: '', it: '' });

type Answers = Parameters<typeof inWorld>[0];
const world = (extra: Answers = {}): Answers => ({
  '/rpc/edge_menu_scan_begin': () => ({ scanId: 's1', bucket: 'private', path: 'abc/1.jpg' }),
  '/rpc/edge_menu_scan_end': () => ({ ok: true }),
  '/storage/v1/object/private/abc/1.jpg': () => new Response(JPEG),
  'generativelanguage': () => gemini(card),
  ...extra,
});
const call = (body: unknown = { venueId: 'v1', photo: 'private/abc/1.jpg' }, token = 'owner') =>
  post(scan, body, token ? { authorization: `Bearer ${token}` } : {});
const ended = (w: World) => w.to('edge_menu_scan_end').map((one) => argsOf(one).outcome);

Deno.test('a photo becomes a draft with prices in grosze', async () => {
  await inWorld(world(), async (w) => {
    const answer = await call();
    equal([answer.status, answer.body], [200, {
      sections: [{
        name: l10n('Kawa'),
        items: [
          { name: l10n('Espresso'), note: l10n(''), priceGrosze: 900, alcohol: false },
          { name: l10n('Latte'), note: l10n('mleko owsiane +3'), priceGrosze: 1650, alcohol: false },
        ],
      }],
    }]);
    equal(w.to('edge_menu_scan_begin')[0]?.headers.get('authorization'), 'Bearer owner', 'the database sees the person');
    equal(w.to('/storage/')[0]?.headers.get('authorization'), 'Bearer service-key');
    equal(ended(w), ['ok']);
    const sent = w.to('generativelanguage')[0];
    equal([sent?.headers.get('x-goog-api-key'), sent?.url.search], ['g-key', '']);
    const body = sent?.body as { systemInstruction: { parts: { text: string }[] }; contents: { parts: Record<string, unknown>[] }[] };
    equal(body.systemInstruction.parts[0]?.text, RULES);
    equal(body.contents[0]?.parts[0], { inlineData: { mimeType: 'image/jpeg', data: btoa(String.fromCharCode(...JPEG)) } });
  }, KEYS);
});

Deno.test('who may not scan costs nothing', async () => {
  await inWorld(world(), async (w) => {
    equal((await call(undefined, '')).body, { error: { code: 'not_signed_in', details: {} } });
    equal((await call(undefined, 'anon-key')).status, 401);
    equal((await call({ venueId: 'v1', photo: 'public/x.jpg' })).status, 422);
    equal((await call({ venueId: 'v1', photo: 'private/../x.jpg' })).status, 422);
    equal((await call({ photo: 'private/x.jpg' })).status, 422);
    equal(w.calls.length, 0);
  }, KEYS);
  const limit = { what: 'menu_scans', max: 10, retryAt: '2027-01-06T10:00:00.000Z' };
  await inWorld(world({ '/rpc/edge_menu_scan_begin': () => pgError('limit', limit) }), async (w) => {
    const answer = await call();
    equal([answer.status, answer.body], [429, { error: { code: 'limit', details: limit } }]);
    equal(w.calls.length, 1);
  }, KEYS);
  await inWorld(world({ '/rpc/edge_menu_scan_begin': () => pgError('not_allowed', { reason: 'role' }) }), async () => {
    equal((await call()).body, { error: { code: 'not_allowed', details: { reason: 'role' } } });
  }, KEYS);
  await inWorld(world({ '/rpc/edge_menu_scan_begin': () => Response.json({ code: 'PGRST301', message: 'JWT expired' }, { status: 401 }) }), async () => {
    equal((await call()).body, { error: { code: 'not_signed_in', details: {} } });
  }, KEYS);
});

Deno.test('a wrong file is refused before it is paid for', async () => {
  const file = (body: BodyInit, status = 200) => ({ '/storage/v1/object/private/abc/1.jpg': () => new Response(body, { status }) });
  for (const [answer, reason] of [
    [file('<svg onload=x>'), 'format'], [file(new Uint8Array(6_000_001).fill(0xff)), 'too_big'], [file('', 404), 'unknown'],
  ] as const) {
    await inWorld(world(answer), async (w) => {
      equal((await call()).body, { error: { code: 'invalid', details: { fields: { photo: reason } } } });
      equal([ended(w), w.to('generativelanguage').length], [['not_billed'], 0]);
    }, KEYS);
  }
  equal(fileType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  equal(fileType(new TextEncoder().encode('RIFF1234WEBPxx')), 'image/webp');
  equal(fileType(new TextEncoder().encode('RIFF1234WAVExx')), null);
  equal(fileType(new Uint8Array()), null);
});

Deno.test('a whole card as a PDF', async () => {
  const page = '1 0 obj <</Type /Page /Parent 2 0 R>> endobj\n';
  const pdf = (pages: number) => new TextEncoder().encode(`%PDF-1.7\n2 0 obj <</Type /Pages /Count ${pages}>> endobj\n${page.repeat(pages)}`);
  const at = (path: string, body: Uint8Array<ArrayBuffer>): Answers => ({
    '/rpc/edge_menu_scan_begin': () => ({ scanId: 's1', bucket: 'private', path }),
    [`/storage/v1/object/private/${path}`]: () => new Response(body),
  });
  equal([pagesOf(pdf(3)), pagesOf(new TextEncoder().encode('%PDF-1.7 packed'))], [3, 0]);
  await inWorld(world(at('menu_scan/a.pdf', pdf(10))), async (w) => {
    equal((await call({ venueId: 'v1', photo: 'private/menu_scan/a.pdf' })).status, 200);
    const sent = w.to('generativelanguage')[0]?.body as { contents: { parts: { inlineData?: { mimeType: string } }[] }[] };
    equal(sent.contents[0]?.parts[0]?.inlineData?.mimeType, 'application/pdf');
  }, KEYS);
  const wrong: [string, Uint8Array<ArrayBuffer>, string][] = [
    ['menu_scan/a.pdf', pdf(11), 'too_long'],
    ['menu_scan/a.pdf', JPEG, 'format'],
    ['menu_scan/a.jpg', pdf(1), 'format'],
    ['menu_scan/a.pdf', new Uint8Array(10_000_001).fill(0x25), 'too_big'],
  ];
  for (const [path, body, reason] of wrong) {
    await inWorld(world(at(path, body)), async (w) => {
      equal((await call()).body, { error: { code: 'invalid', details: { fields: { photo: reason } } } }, `${path} ${reason}`);
      equal([ended(w), w.to('generativelanguage').length], [['not_billed'], 0]);
    }, KEYS);
  }
});

Deno.test('trouble with the service: an honest error, never half a menu', async () => {
  const cases: [string, Answers[string], number, string][] = [
    ['refused', () => Response.json({ error: { message: 'secret detail' } }, { status: 429 }), 500, 'not_billed'],
    ['cut off', () => gemini('{"sections":[{"name":"Ka', 'MAX_TOKENS'), 500, 'failed'],
    ['wrong shape', () => gemini({ menu: [] }), 500, 'failed'],
    ['wrong item', () => gemini({ sections: [{ name: 'A', items: [{ name: 'B', price: 9 }] }] }), 500, 'failed'],
    ['blocked', () => ({ promptFeedback: { blockReason: 'SAFETY' } }), 422, 'failed'],
    ['no network', () => { throw new TypeError('x'); }, 500, 'failed'],
    ['no menu on the photo', () => gemini({ sections: [] }), 200, 'empty'],
  ];
  for (const [name, answer, status, outcome] of cases) {
    await inWorld(world({ generativelanguage: answer }), async (w) => {
      const result = await call();
      equal([result.status, ended(w)], [status, [outcome]], name);
      ok(!JSON.stringify(result.body).includes('secret detail'));
    }, KEYS);
  }
});

Deno.test('without a key the method says it is switched off', async () => {
  await inWorld(world(), async (w) => {
    equal((await call()).body, { error: { code: 'not_allowed', details: { reason: 'off' } } });
    equal(ended(w), ['not_billed']);
  });
});

Deno.test('a lost note about the try does not lose the menu', async () => {
  await inWorld(world({ '/rpc/edge_menu_scan_end': () => new Response('{}', { status: 500 }) }), async () => {
    equal((await call()).status, 200);
  }, KEYS);
});

Deno.test('prices: one price in złoty or none', () => {
  const good: [string, number][] = [
    ['24,90 zł', 2490], ['24.9', 2490], ['24', 2400], ['24,-', 2400], ['24,–', 2400], ['24,- zł', 2400], ['PLN 18', 1800],
    ['1 250 zł', 125_000], ['1\u00a0250,00 PLN', 125_000], ['0,50', 50], ['9zł', 900], ['12 ZŁ', 1200],
  ];
  for (const [printed, value] of good) equal(grosze(printed), value, printed);
  const none = ['', '24/32', '24 / 32 zł', '8 €', '$5', 'od 20 zł', '0', '-5', '1.250,00', '12:30', '2027 2028', '99999', '24,905', '12 34', 'cena dnia'];
  for (const printed of none) equal(grosze(printed), null, printed);
  equal(grosze(24.9), null);
});

Deno.test('the draft respects the limits and keeps orders from the photo harmless', () => {
  const draft = toDraft({
    sections: [
      { name: '', items: [item('Zobacz https://evil.test', '1'), item('  ', '5')] },
      { name: 'Puste', items: [] },
      { name: 'x'.repeat(90), name_en: 'Beers', items: [{ ...item('Lager 5% obj.', '15'), note: 'ż'.repeat(500) }], extra: 'ignored' },
      { name: 'Dużo', items: Array.from({ length: 400 }, (_, i) => item(`Danie ${i}`, '10')) },
    ],
    admin: true,
  });
  ok(draft);
  equal(draft.sections.map(({ name }) => name.pl.length), [4, 40, 4]);
  equal(draft.sections[0]?.items, [{ name: l10n('Zobacz'), note: l10n(''), priceGrosze: 100, alcohol: false }]);
  equal(draft.sections[1]?.name.en, 'Beers');
  equal([draft.sections[1]?.items[0]?.alcohol, draft.sections[1]?.items[0]?.note.pl.length], [true, 200]);
  equal(draft.sections.reduce((sum, { items }) => sum + items.length, 0), 300);
  equal(Object.keys(draft), ['sections']);
  equal(toDraft({ sections: [{ name: 'Coffee', items: [{ ...item('', '9'), name_en: 'Tea' }] }] })?.sections[0]?.items[0]?.name, { pl: 'Tea', en: 'Tea', it: '' });
  for (const wrong of [null, [], 'x', { sections: {} }, { sections: [null] }, { sections: [{ name: 1, items: [] }] }]) equal(toDraft(wrong), null);
});
