/**
 * Takes back at Apple the permission somebody gave us with „Sign in with Apple”: Apple asks for it when an account is
 * deleted (App Review 5.1.1(v)). The phone brings the token it got at sign-in, only the owner's key can spend it.
 */
import { broken, failure, personOf, tokenOf } from '../_shared/db.ts';
import { forApp } from '../_shared/http.ts';
import { secret } from '../_shared/secret.ts';

const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 8_000;
const LIFE_S = 300;
const MAX_TOKEN = 2_000;

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const part = (value: unknown): string => base64url(new TextEncoder().encode(JSON.stringify(value)));

/** The .p8 file as it is, also when its lines were lost or written as "\n" on the way into the settings. */
async function readKey(file: string): Promise<CryptoKey> {
  const body = file.replaceAll('\\n', '').replace(/-----[A-Z ]+-----/g, '').replace(/\s/g, '');
  return await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(body), (char) => char.charCodeAt(0)),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
}

/** Made anew for every request, so unlike the secret typed into Supabase it never runs out. */
async function clientSecret(team: string, keyId: string, client: string, file: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const said = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: team, iat: now, exp: now + LIFE_S, aud: APPLE, sub: client })}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await readKey(file), new TextEncoder().encode(said));
  return `${said}.${base64url(new Uint8Array(signature))}`;
}

export default forApp(async ({ token }, request) => {
  const access = tokenOf(request);
  if (!access || !(await personOf(access))) throw failure('not_signed_in', {});
  if (typeof token !== 'string' || !token || token.length > MAX_TOKEN) throw failure('invalid', { fields: { token: 'format' } });

  const [team, keyId, client, file] = await Promise.all(
    ['APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_SERVICES_ID', 'APPLE_PRIVATE_KEY'].map(secret),
  );
  if (!team || !keyId || !client || !file) throw failure('not_allowed', { reason: 'off' });

  const client_secret = await clientSecret(team, keyId, client, file).catch((error) => {
    throw broken('APPLE_PRIVATE_KEY is not the content of a .p8 file', error);
  });
  let answer: Response;
  try {
    answer = await fetch(`${APPLE}/auth/revoke`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: client, client_secret, token, token_type_hint: 'refresh_token' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw broken('no answer from Apple', error);
  }
  // Apple says 200 also about a token taken back before.
  const said = (await answer.text()).slice(0, 300);
  if (!answer.ok) throw broken(`Apple answered ${answer.status}`, said);
  return { ok: true };
});
