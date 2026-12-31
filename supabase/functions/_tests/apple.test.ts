import { deepStrictEqual as equal, ok } from 'node:assert';
import handler from '../apple-revoke/handler.ts';
import { inWorld, post } from './world.ts';

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
const lines = btoa(String.fromCharCode(...pkcs8)).match(/.{1,64}/g) ?? [];
const P8 = `-----BEGIN PRIVATE KEY-----\n${lines.join('\n')}\n-----END PRIVATE KEY-----\n`;
const KEYS = { APPLE_TEAM_ID: 'TEAM123456', APPLE_KEY_ID: 'KEY1234567', APPLE_SERVICES_ID: 'app.tapi.logowanie', APPLE_PRIVATE_KEY: P8 };

const person = { '/auth/v1/user': () => ({ id: 'ola' }) };
const ola = { authorization: 'Bearer token-of-ola' };
const bytes = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
const read = (text: string) => JSON.parse(new TextDecoder().decode(bytes(text)));

/** The world of the other tests reads JSON, Apple gets a form: this one keeps the form. */
async function withApple(status: number, work: (forms: URLSearchParams[]) => Promise<void>, env: Record<string, string> = KEYS) {
  const forms: URLSearchParams[] = [];
  await inWorld(person, async () => {
    const world = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      if (String(input) !== 'https://appleid.apple.com/auth/revoke') return await world(input, init);
      forms.push(new URLSearchParams(String(init?.body)));
      return new Response(status === 200 ? '' : '{"error":"invalid_client"}', { status });
    };
    try {
      await work(forms);
    } finally {
      globalThis.fetch = world;
    }
  }, env);
}

Deno.test('the token of the person is taken back with a secret signed by the key of the owner', async () => {
  for (const file of [P8, P8.replaceAll('\n', '\\n'), P8.replaceAll('\n', ' ')]) {
    await withApple(200, async (forms) => {
      equal((await post(handler, { token: 'apple-refresh' }, ola)).body, { ok: true });
      const form = forms[0] ?? new URLSearchParams();
      equal([form.get('client_id'), form.get('token'), form.get('token_type_hint')], ['app.tapi.logowanie', 'apple-refresh', 'refresh_token']);
      const [head = '', body = '', signature = ''] = (form.get('client_secret') ?? '').split('.');
      equal(read(head), { alg: 'ES256', kid: 'KEY1234567' });
      const { iat, exp, ...rest } = read(body);
      equal(rest, { iss: 'TEAM123456', aud: 'https://appleid.apple.com', sub: 'app.tapi.logowanie' });
      equal(exp - iat, 300);
      ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, bytes(signature), new TextEncoder().encode(`${head}.${body}`)));
    }, { ...KEYS, APPLE_PRIVATE_KEY: file });
  }
});

Deno.test('nobody signed in, a public key or a strange body never reach Apple', async () => {
  await withApple(200, async (forms) => {
    equal((await post(handler, { token: 'x' })).status, 401);
    equal((await post(handler, { token: 'x' }, { authorization: 'Bearer anon-key' })).status, 401);
    for (const token of [undefined, '', 7, 'x'.repeat(2_001)]) equal((await post(handler, { token }, ola)).status, 422);
    equal(forms.length, 0);
  });
});

Deno.test('without the keys it is off, and a refusal of Apple stays in the log', async () => {
  await withApple(200, async (forms) => {
    equal((await post(handler, { token: 'x' }, ola)).body, { error: { code: 'not_allowed', details: { reason: 'off' } } });
    equal(forms.length, 0);
  }, { ...KEYS, APPLE_KEY_ID: '' });
  await withApple(400, async () => {
    const answer = await post(handler, { token: 'x' }, ola);
    equal(answer.status, 500);
    ok(!JSON.stringify(answer.body).includes('invalid_client'));
  });
  await withApple(200, async () => equal((await post(handler, { token: 'x' }, ola)).status, 500), { ...KEYS, APPLE_PRIVATE_KEY: 'nie klucz' });
});
