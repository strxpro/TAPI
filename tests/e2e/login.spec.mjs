/** Logowanie przez Google i Apple: droga przez okno telefonu i droga, na której przeglądarka zamyka całą stronę i otwiera ją od nowa. */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'login.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/login/page.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const SERVER = 'https://example.supabase.co';
const open = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': '*' };
const json = (body, status = 200) => ({ status, headers: open, contentType: 'application/json', body: JSON.stringify(body) });
const page = (script) => ({ status: 200, contentType: 'text/html', body: `<title>Google</title><script>${script}</script>` });

/** A server with one person. `company`: what its page does with the person. */
function world(company = (back) => `location.replace(${JSON.stringify(`${back}&code=kod-1`)})`) {
  const seen = { authorize: null, tokens: 0, open: true };
  const user = { id: 'ola', email: 'ola@example.com', user_metadata: { full_name: 'Ola Nowak' }, identities: [{ provider: 'google', identity_id: '1', identity_data: { email: 'ola@example.com' }, created_at: '2027-01-05T12:00:00Z' }] };
  const network = (url) => {
    const { pathname, searchParams } = new URL(url);
    if (!seen.open) return undefined;
    if (pathname.endsWith('/settings')) return json({ external: { google: true, apple: false } });
    if (pathname.endsWith('/authorize')) return ((seen.authorize = searchParams), page(company(searchParams.get('redirect_to'))));
    if (pathname.endsWith('/token')) return (seen.tokens++, json({ access_token: 'a', refresh_token: 'b', expires_in: 3600, user }));
    if (pathname.endsWith('/user')) return json(user);
    if (url.includes('api_session_get')) return json({ me: seen.tokens ? { id: 'ola', name: 'Ola', termsAccepted: true, blocked: null, isAdmin: false } : null, hasVenues: false, unread: 0, now: new Date().toISOString() });
    return { status: 204, headers: open };
  };
  return { seen, network };
}
const says = (h, id, text) => expect(h.page.locator(`#${id}`)).toHaveText(text);
/** The body of the request that trades the code for a session. */
const traded = (h) => {
  const bodies = [];
  h.page.on('request', (request) => request.url().includes('/token') && request.method() === 'POST' && bodies.push(request.postDataJSON()));
  return bodies;
};
const hashed = (verifier) => createHash('sha256').update(verifier).digest('base64url');

const browser = world();
test('przeglądarka: strona Google w miejscu aplikacji, powrót loguje, w adresie nic nie zostaje', { view, native: false, network: browser.network }, async (h) => {
  await says(h, 'engine', 'live');
  const bodies = traded(h);
  await h.tap('button:text-is("google")');
  await says(h, 'me', 'Ola');
  await says(h, 'name', 'Ola');
  await says(h, 'ways', 'google:ola@example.com apple:nie');
  expect(h.page.url()).toBe('https://tapi.local/');
  expect(browser.seen.authorize.get('redirect_to')).toMatch(/^https:\/\/tapi\.local\/\?auth=[\w-]{43}$/);
  expect(bodies).toHaveLength(1);
  expect(bodies[0].auth_code).toBe('kod-1');
  expect(hashed(bodies[0].code_verifier)).toBe(browser.seen.authorize.get('code_challenge'));
  // The memory of the trip is gone, and a second start does not sign in again.
  expect(await h.page.evaluate(() => Object.entries(localStorage).filter(([key, value]) => key.includes('login') && value).length)).toBe(0);
  await h.page.reload();
  await says(h, 'me', 'Ola');
  expect(browser.seen.tokens).toBe(1);
});

const refused = world((back) => `location.replace(${JSON.stringify(`${back}&error=access_denied&error_code=provider_email_needs_verification`)})`);
test('przeglądarka: odmowa po powrocie jest powiedziana, także na nowo otwartej stronie', { view, native: false, network: refused.network }, async (h) => {
  await h.tap('button:text-is("google")');
  await says(h, 'trouble', 'google unconfirmed');
  await says(h, 'me', 'nikt');
});

const strange = world();
test('przeglądarka: podrzucony link z kodem nie loguje i znika z adresu', { view, native: false, network: strange.network, path: `/?auth=${'x'.repeat(43)}&code=cudzy` }, async (h) => {
  await says(h, 'engine', 'live');
  await h.page.waitForTimeout(300);
  await says(h, 'me', 'nikt');
  expect(strange.seen.tokens).toBe(0);
  expect(h.page.url()).toBe('https://tapi.local/');
});

/** The window of the phone. `turn` says how it ends. */
const phone = { emit: null, turn: null, opened: [] };
const native = {
  'vault.get': ({ key }) => phone[`vault.${key}`] ?? null,
  'vault.set': ({ key, value }) => ((phone[`vault.${key}`] = value), null),
  'login.open': (asked) => (phone.opened.push(asked), phone.turn(asked)),
  'login.close': () => null,
};
const back = async (url) => (await phone.emit('login', { url }), { status: 'returned' });

const live = world();
test('telefon: okno systemu, dwa stuknięcia, „Wróć”, zamknięte okno, brak sieci i na końcu wejście', { view, native, network: live.network, boot: { loginBack: 'tapi://auth/' }, allowErrors: true }, async (h) => {
  phone.emit = h.emit;
  const bodies = traded(h);
  // Closed by the person: not a word.
  phone.turn = () => ({ status: 'closed' });
  await h.tap('button:text-is("google")');
  await expect.poll(() => phone.opened.length).toBe(1);
  await says(h, 'busy', '');
  await says(h, 'trouble', '');
  // Apple is switched off at this server: said before any window.
  await h.tap('button:text-is("apple")');
  await says(h, 'trouble', 'apple off');
  expect(phone.opened).toHaveLength(1);
  // The window stays open and the person calls it off in the app.
  phone.turn = () => new Promise(() => {});
  await h.tap('button:text-is("google")');
  await says(h, 'busy', 'google away');
  await h.tap('text=Wróć');
  await says(h, 'busy', '');
  await says(h, 'trouble', '');
  expect(h.calls('login.close').length).toBeGreaterThan(0);
  // A cellar.
  live.seen.open = false;
  await h.tap('button:text-is("google")');
  await says(h, 'trouble', 'google offline');
  live.seen.open = true;
  // And in.
  phone.turn = async (asked) => (await back(`tapi://auth/${'z'.repeat(43)}?code=cudzy`), back(`${asked.back}?code=kod-1`));
  await h.tap('button:text-is("google")');
  await says(h, 'me', 'Ola');
  await says(h, 'trouble', '');
  expect(bodies.map((body) => body.auth_code)).toEqual(['kod-1']);
  const last = phone.opened.at(-1);
  expect(new URL(last.url).searchParams.get('code_challenge')).toBe(hashed(bodies[0].code_verifier));
  expect(last.back).toMatch(/^tapi:\/\/auth\/[\w-]{43}$/);
  expect(phone['vault.login'] ?? null).toBe(null);
  expect(String(phone['vault.session'])).toContain('ola');
});

const plain = world();
test('Expo Go w domowej sieci: nie ma dokąd wrócić, więc nie ma guzików', { view, network: plain.network, boot: { loginBack: null } }, async (h) => {
  await says(h, 'engine', 'live');
  await expect(h.page.getByRole('button')).toHaveCount(1);
});
