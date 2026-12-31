import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, test } from 'node:test';
import { LOGIN, providersFor } from '../config/login';
import { challengeOf, newSecret, sha256 } from './pkce';
import { ApiError, isApiError, type ErrorCode, type ErrorDetails, type Provider, type ProviderEnd } from './contract';
import { LiveAuth } from './session';
import { memoryNotes, memoryVault, type Vault } from './storage';
import { explainProvider, firstNameIn, readReturn, readTrip, refusalIn, surnameIn, TRIP_MS, tripQuery, waysIn, type LoginWindow } from './trip';
import { troubleOf } from './useProviders';

const URL_ = 'https://baza.test';
const HOME = 'tapi://auth/';

/* ═══════════════════════════════════════════════ a small Supabase and a small Google ═══ */

interface Account {
  id: string;
  email: string;
  ways: { provider: string; identity_id: string; identity_data: { email: string; given_name?: string }; created_at: string }[];
  banned?: boolean;
}
interface Visitor {
  email: string;
  name?: string;
  /** Google or Apple says the address is theirs. */
  sure?: boolean;
}

/** Only what the app relies on, answering like GoTrue. The same steps were run against the real one, see docs/LOGOWANIE.md. */
function server(options: { on?: Provider[]; linking?: boolean } = {}) {
  const on = options.on ?? ['google', 'apple'];
  const accounts: Account[] = [];
  const flows = new Map<string, { challenge: string; back: string; provider: string; link: string | null }>();
  const codes = new Map<string, { flow: string; account: Account; used: boolean }>();
  const sessions = new Map<string, string>();
  const calls: { path: string; body: Record<string, unknown>; bearer: string }[] = [];
  /** `true` = the next such request breaks before the server hears it. */
  const cut: string[] = [];
  let n = 0;
  const next = (what: string) => `${what}-${++n}`;
  const refuse = (status: number, code: string) => Response.json({ code: status, error_code: code, msg: code }, { status });

  const add = (email: string, provider = 'email'): Account => {
    const account: Account = { id: next('person'), email, ways: [] };
    way(account, provider, { email });
    accounts.push(account);
    return account;
  };
  const way = (account: Account, provider: string, about: { email: string; given_name?: string }) =>
    void account.ways.push({ provider, identity_id: next('identity'), identity_data: about, created_at: '2027-01-05T12:00:00Z' });
  const userOf = (account: Account) => ({ id: account.id, email: account.email, identities: account.ways, user_metadata: account.ways.find((one) => one.provider !== 'email')?.identity_data ?? {} });
  const session = (account: Account) => {
    const access = next('access');
    sessions.set(access, account.id);
    return { access_token: access, refresh_token: next('refresh'), expires_in: 3600, user: userOf(account) };
  };

  async function fetcher(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = new URL(String(input));
    const path = url.pathname.replace('/auth/v1/', '');
    const bearer = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '') ?? '';
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: path + url.search, body, bearer });
    if (cut[0] !== undefined && path.startsWith(cut[0])) {
      cut.shift();
      throw new TypeError('Failed to fetch');
    }
    const who = accounts.find((one) => one.id === sessions.get(bearer));
    if (path === 'settings') return Response.json({ external: { google: on.includes('google'), apple: on.includes('apple'), email: true } });
    if (path === 'token' && url.searchParams.get('grant_type') === 'pkce') {
      const code = codes.get(String(body.auth_code));
      const flow = code && flows.get(code.flow);
      if (!code || !flow || code.used) return refuse(404, 'flow_state_not_found');
      if (createHash('sha256').update(String(body.code_verifier)).digest('base64url') !== flow.challenge) return refuse(400, 'bad_code_verifier');
      code.used = true;
      if (code.account.banned) return refuse(403, 'user_banned');
      return Response.json({ ...session(code.account), provider_token: 'theirs', ...(flow.provider === 'apple' && { provider_refresh_token: 'apple-refresh' }) });
    }
    if (path === '/functions/v1/apple-revoke' || path === 'functions/v1/apple-revoke') return who ? Response.json({ ok: true }) : refuse(401, 'bad_jwt');
    if (path === 'logout') return (sessions.delete(bearer), new Response(null, { status: 204 }));
    if (!who) return refuse(401, 'session_not_found');
    if (path === 'user') return Response.json(userOf(who));
    if (path === 'user/identities/authorize') {
      if (options.linking === false) return refuse(404, 'manual_linking_disabled');
      return Response.json({ url: depart(url.searchParams, who.id) });
    }
    const gone = /^user\/identities\/(.+)$/.exec(path)?.[1];
    if (gone && init?.method === 'DELETE') {
      if (who.ways.length < 2) return refuse(422, 'single_identity_not_deletable');
      who.ways = who.ways.filter((one) => one.identity_id !== gone);
      return Response.json({});
    }
    throw new Error(`unexpected request: ${path}`);
  }

  function depart(query: URLSearchParams, link: string | null): string {
    const flow = next('flow');
    assert.equal(query.get('code_challenge_method'), 's256');
    flows.set(flow, { challenge: query.get('code_challenge') ?? '', back: query.get('redirect_to') ?? '', provider: query.get('provider') ?? '', link });
    return `https://accounts.example/${query.get('provider')}?state=${flow}`;
  }

  /** What the browser of the phone goes through: our server, the page of the company, our server, and back to the app. */
  function visit(url: string, visitor: Visitor | 'refuses'): string {
    const first = new URL(url);
    const state = new URL(first.pathname.endsWith('/authorize') ? depart(first.searchParams, null) : url).searchParams.get('state') ?? '';
    const flow = flows.get(state);
    assert.ok(flow, 'nobody started this');
    const back = (answer: Record<string, string>) => `${flow.back}${flow.back.includes('?') ? '&' : '?'}${new URLSearchParams(answer)}`;
    if (visitor === 'refuses') return back({ error: 'access_denied', error_description: 'The user said no' });
    const { email, name, sure = true } = visitor;
    const about = { email, ...(name && { given_name: name, family_name: 'Nowak' }) };
    const theirs = accounts.find((one) => one.ways.some((w) => w.provider === flow.provider && w.identity_data.email === email));
    let account: Account | undefined;
    if (flow.link) {
      account = accounts.find((one) => one.id === flow.link);
      if (theirs && theirs !== account) return back({ error: 'server_error', error_code: 'identity_already_exists', error_description: 'x' });
      if (account && !theirs) way(account, flow.provider, about);
    } else {
      account = theirs ?? (sure ? accounts.find((one) => one.email === email) : undefined);
      if (!account && !sure) return back({ error: 'access_denied', error_code: 'provider_email_needs_verification', error_description: 'x' });
      if (!account) accounts.push((account = { id: next('person'), email, ways: [] }));
      if (!theirs) way(account, flow.provider, about);
    }
    const code = next('code');
    codes.set(code, { flow: state, account: account as Account, used: false });
    return back({ code });
  }
  return { fetcher, visit, accounts, add, calls, cut, session, codes, asked: (path: string) => calls.filter((call) => call.path.startsWith(path)) };
}
type Server = ReturnType<typeof server>;

/** The window of the phone. By default the person signs in as `who` and comes back. */
function phone(at: Server, who: Visitor | 'refuses' = { email: 'ola@example.com', name: 'Ola' }) {
  const listeners = new Set<(url: string) => void>();
  const opened: { url: string; back: string }[] = [];
  const self = {
    opened,
    closed: 0,
    trip: memoryVault() as Vault & { value: string | null },
    who,
    /** `null` = the window is closed without an answer, `'open'` = it stays open. */
    turn: null as null | ((url: string) => string | null | 'open'),
    arrive: (url: string) => listeners.forEach((listener) => listener(url)),
  };
  const login: LoginWindow = {
    providers: ['google', 'apple'],
    back: HOME,
    trip: self.trip,
    async open(url, back) {
      opened.push({ url, back });
      const end = self.turn ? self.turn(url) : at.visit(url, self.who);
      if (end === 'open') return new Promise(() => {});
      if (end === null) return { status: 'closed' };
      self.arrive(end);
      return { status: 'returned' };
    },
    close: () => void self.closed++,
    onReturn: (listener) => (listeners.add(listener), () => void listeners.delete(listener)),
  };
  return Object.assign(self, { login });
}

function app(at: Server, window = phone(at), vault = memoryVault(), clock = { now: Date.parse('2027-01-05T12:00:00Z') }) {
  const auth = new LiveAuth({ url: URL_, key: 'klucz', vault, notes: memoryNotes(), fetch: at.fetcher, now: () => clock.now, login: window.login });
  return { auth, window, vault, clock };
}
async function signedIn(at: Server, account: Account, window = phone(at)) {
  const made = at.session(account);
  const kept = { url: URL_, personId: account.id, access: made.access_token, refresh: made.refresh_token, expiresAt: Date.parse('2027-01-05T13:00:00Z') };
  const ready = app(at, window, memoryVault(JSON.stringify(kept)));
  await ready.auth.ready;
  return ready;
}
async function refusal<C extends ErrorCode>(call: Promise<unknown>, code: C): Promise<ErrorDetails[C]> {
  const outcome = await call.then((value) => ({ value }), (error: unknown) => ({ error }));
  if ('error' in outcome && isApiError(outcome.error, code)) return outcome.error.details;
  throw new Error(`expected ${code}, got ${JSON.stringify(outcome)}`);
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/* ═══════════════════════════════════════════════════════════════════════ the tests ═══ */

describe('the switch', () => {
  test('without the keys of the owner nobody sees a button', () => {
    assert.deepEqual(LOGIN, { google: false, apple: false });
    for (const platform of ['ios', 'android', 'web'] as const) assert.deepEqual(providersFor(platform), []);
  });
  test('an iPhone never gets Google without Apple beside it', () => {
    const google = { google: true, apple: false };
    assert.deepEqual(providersFor('ios', google), []);
    assert.deepEqual(providersFor('android', google), ['google']);
    assert.deepEqual(providersFor('ios', { google: true, apple: true }), ['apple', 'google']);
    assert.deepEqual(providersFor('web', { google: true, apple: true }), ['google', 'apple']);
  });
  test('a build nobody can be sent back to shows none and starts nothing', async () => {
    const at = server();
    const window = phone(at);
    window.login.back = null;
    const { auth } = app(at, window);
    assert.deepEqual(auth.providers, []);
    assert.deepEqual(await refusal(auth.signInWith('google', 'pl'), 'not_allowed'), { reason: 'off' });
    assert.equal(at.calls.length, 0);
  });
  test('on in the app but off at the server: said before any window opens', async () => {
    const at = server({ on: ['google'] });
    const { auth, window } = app(at);
    assert.deepEqual(await refusal(auth.signInWith('apple', 'pl'), 'not_allowed'), { reason: 'off' });
    assert.equal(window.opened.length, 0);
  });
});

describe('secrets of a trip', () => {
  test('SHA-256 is the real one, at every length around a block', () => {
    for (const length of [0, 1, 43, 54, 55, 56, 57, 63, 64, 65, 119, 120, 1000]) {
      const text = 'zażółć'.repeat(200).slice(0, length);
      assert.equal(Buffer.from(sha256(text)).toString('hex'), createHash('sha256').update(text).digest('hex'), String(length));
    }
    // The example of RFC 7636, appendix B.
    assert.equal(challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
  test('a secret has 256 bits and fits both places it goes to', () => {
    const many = new Set(Array.from({ length: 200 }, () => newSecret()));
    assert.equal(many.size, 200);
    for (const one of many) assert.match(one, /^[A-Za-z0-9_-]{43}$/);
  });
  test('the verifier never goes with the person, only its hash', async () => {
    const at = server();
    const { auth, window } = app(at);
    let kept = '';
    window.turn = (url) => ((kept = window.trip.value ?? ''), at.visit(url, { email: 'ola@example.com' }));
    await auth.signInWith('google', 'it');
    const { verifier, word } = JSON.parse(kept) as { verifier: string; word: string };
    const { url, back } = window.opened[0] ?? assert.fail();
    assert.ok(!url.includes(verifier) && url.includes(challengeOf(verifier)));
    assert.equal(back, HOME + word);
    assert.notEqual(word, verifier);
    const query = new URL(url).searchParams;
    assert.deepEqual([query.get('provider'), query.get('prompt'), query.get('hl')], ['google', 'select_account', 'it']);
    assert.equal(new URLSearchParams(tripQuery('apple', back, 'x', 'pl')).get('prompt'), null);
  });
});

describe('signing in', () => {
  test('somebody new: signed in, the trip forgotten, the first name kept for the form', async () => {
    const at = server();
    const { auth, window, vault } = app(at, phone(at, { email: 'ola@example.com', name: 'Ola Maria Nowak' }));
    const steps: string[] = [];
    const told: (string | null)[] = [];
    auth.onChange((id) => told.push(id));
    const done = await auth.signInWith('google', 'pl', () => steps.push('back'));
    assert.equal(done?.personId, at.accounts[0]?.id);
    assert.equal(auth.person(), done?.personId);
    assert.deepEqual(steps, ['back']);
    assert.deepEqual([auth.suggestedName(), auth.suggestedSurname()], ['Ola', 'Nowak']);
    assert.equal(window.trip.value, null);
    assert.equal(told.at(-1), done?.personId);
    // After a restart it is the same person with the same name.
    const again = app(at, phone(at), vault).auth;
    await again.ready;
    assert.deepEqual([again.person(), again.suggestedName(), again.suggestedSurname()], [done?.personId, 'Ola', 'Nowak']);
  });
  test('an address confirmed by the company opens the account it already has', async () => {
    const at = server();
    const ola = at.add('ola@example.com');
    const { auth } = app(at);
    assert.equal((await auth.signInWith('google', 'pl'))?.personId, ola.id);
    assert.equal(at.accounts.length, 1);
    const [google] = await auth.ways();
    assert.deepEqual(google, { provider: 'google', connected: { email: 'ola@example.com', hidden: false, since: '2027-01-05T12:00:00Z' }, removable: true });
  });
  test('an address nobody confirmed opens nothing', async () => {
    const at = server();
    const ola = at.add('ola@example.com');
    const { auth } = app(at, phone(at, { email: 'ola@example.com', sure: false }));
    assert.deepEqual(await refusal(auth.signInWith('google', 'pl'), 'invalid'), { fields: { email: 'unknown' } });
    assert.equal(auth.person(), null);
    assert.equal(ola.ways.length, 1);
  });
  test('an account without an address is refused, and its session closed', async () => {
    const at = server();
    const { auth, window } = app(at);
    window.turn = (url) => {
      const end = at.visit(url, { email: 'x@example.com' });
      const made = at.accounts[0] ?? assert.fail();
      made.email = '';
      return end;
    };
    assert.deepEqual(await refusal(auth.signInWith('google', 'pl'), 'conflict'), { reason: 'taken', id: null });
    await settle();
    assert.equal(at.asked('logout').length, 1);
    assert.equal(auth.person(), null);
  });
  test('closing the window and saying no there are not failures', async () => {
    const at = server();
    const { auth, window } = app(at);
    window.turn = () => null;
    assert.equal(await auth.signInWith('google', 'pl'), null);
    window.turn = null;
    window.who = 'refuses';
    assert.equal(await auth.signInWith('apple', 'pl'), null);
    assert.equal(window.trip.value, null);
    assert.equal(auth.person(), null);
  });
  test('Android says "closed" first and brings the answer a moment later', async () => {
    const at = server();
    const { auth, window } = app(at);
    window.turn = (url) => (setTimeout(() => window.arrive(at.visit(url, { email: 'ola@example.com' })), 200), null);
    assert.ok(await auth.signInWith('google', 'pl'));
  });
  test('no connection is said before the window, and one lost on the way back is tried again', async () => {
    const at = server();
    const { auth, window } = app(at);
    at.cut.push('settings');
    await refusal(auth.signInWith('google', 'pl'), 'offline');
    assert.equal(window.opened.length, 0);
    at.cut.push('token');
    assert.ok(await auth.signInWith('google', 'pl'));
    assert.equal(at.asked('token').length, 2);
  });
  test('a blocked person hears that they are blocked', async () => {
    const at = server();
    at.add('ola@example.com').banned = true;
    assert.deepEqual(await refusal(app(at).auth.signInWith('google', 'pl'), 'not_allowed'), { reason: 'blocked' });
  });
  test('called off: the window closes, nothing is said, a late answer opens nothing', async () => {
    const at = server();
    const { auth, window } = app(at);
    let late = '';
    window.turn = (url) => ((late = at.visit(url, { email: 'ola@example.com' })), 'open');
    const trip = auth.signInWith('google', 'pl');
    while (!window.opened.length) await settle();
    auth.cancelProvider();
    assert.equal(await trip, null);
    assert.equal(window.closed, 1);
    await settle();
    window.arrive(late);
    await settle();
    assert.equal(auth.person(), null);
    assert.equal(at.asked('token').length, 0);
  });
  test('two taps: the first trip is called off, the second one signs in', async () => {
    const at = server();
    const { auth, window } = app(at);
    window.turn = () => 'open';
    const first = auth.signInWith('google', 'pl');
    while (!window.opened.length) await settle();
    window.turn = null;
    const second = auth.signInWith('apple', 'pl');
    assert.equal(await first, null);
    assert.ok(await second);
  });
});

describe('attacks', () => {
  test('a link with somebody else’s code signs nobody in, with a trip under way or without', async () => {
    const at = server();
    const { auth, window } = app(at);
    // The thief went through all of it in their own phone and sends the last address to Ola.
    const thief = app(at, phone(at, { email: 'thief@example.com' }));
    let bait = '';
    thief.window.turn = (url) => ((bait = at.visit(url, { email: 'thief@example.com' })), null);
    await thief.auth.signInWith('google', 'pl');
    assert.match(bait, /^tapi:\/\/auth\/[\w-]{43}\?code=/);

    window.arrive(bait);
    await settle();
    assert.equal(auth.person(), null);

    window.turn = (url) => {
      const mine = at.visit(url, { email: 'ola@example.com' });
      window.arrive(bait);
      window.arrive(`${HOME}${newSecret()}?code=code-1`);
      window.arrive(`${HOME}${newSecret()}?error=access_denied`);
      return mine;
    };
    const done = await auth.signInWith('google', 'pl');
    assert.equal(at.accounts.find((one) => one.id === done?.personId)?.email, 'ola@example.com');
    assert.equal(at.asked('token').length, 1);
  });
  test('whoever catches the code on the way has nothing to exchange it with', async () => {
    const at = server();
    const { auth, window } = app(at);
    let caught = '';
    window.turn = (url) => ((caught = at.visit(url, { email: 'ola@example.com' })), null);
    await auth.signInWith('google', 'pl');
    const code = readReturn(caught)?.answer.get('code');
    const stolen = await at.fetcher(`${URL_}/auth/v1/token?grant_type=pkce`, { method: 'POST', body: JSON.stringify({ auth_code: code, code_verifier: newSecret() }) });
    assert.equal(stolen.status, 400);
  });
  test('the same answer twice signs in once', async () => {
    const at = server();
    const { auth, window } = app(at);
    let end = '';
    window.turn = (url) => ((end = at.visit(url, { email: 'ola@example.com' })), window.arrive(end), end);
    await auth.signInWith('google', 'pl');
    window.arrive(end);
    await settle();
    assert.equal(at.asked('token').length, 1);
  });
  test('an address that is not ours to come back to is not read at all', () => {
    const word = newSecret();
    for (const url of ['', `tapi://auth/${word.slice(0, 10)}?code=x`, `tapi://auth/${word}/x?code=x`, `tapi://auth?code=x`, `https://tapi.app/auth/${word}?code=x`, `tapi://evil/${word}?code=x`, `xtapi://auth/${word}?code=x`]) {
      assert.equal(readReturn(url), null, url);
    }
  });
  test('a trip of another server, an old one and a torn one are not gone on with', () => {
    const now = 1_800_000_000_000;
    const trip = { url: URL_, provider: 'google', intent: 'signIn', word: newSecret(), verifier: newSecret(), at: now, personId: null };
    assert.deepEqual(readTrip(JSON.stringify(trip), URL_, now), trip);
    assert.equal(readTrip(JSON.stringify(trip), URL_, now + TRIP_MS + 1), null);
    assert.equal(readTrip(JSON.stringify(trip), URL_, now - TRIP_MS - 1), null);
    assert.equal(readTrip(JSON.stringify(trip), 'https://inna.test', now), null);
    for (const change of [{ provider: 'facebook' }, { intent: 'admin' }, { verifier: '' }, { word: 7 }, { at: 'dziś' }]) assert.equal(readTrip(JSON.stringify({ ...trip, ...change }), URL_, now), null);
    for (const raw of [null, '', '{', '[]', '"x"']) assert.equal(readTrip(raw, URL_, now), null);
  });
  test('connecting is for the person who began it: a change of the account on the way stops it', async () => {
    const at = server();
    const ola = at.add('ola@example.com');
    const { auth, window } = await signedIn(at, ola);
    window.turn = (url) => {
      const end = at.visit(url, { email: 'ola.prywatnie@example.com' });
      void auth.signOut();
      return end;
    };
    await refusal(auth.connect('google', 'pl'), 'not_signed_in');
    assert.equal(at.asked('token').length, 0);
  });
});

describe('the app was closed under the page of the company', () => {
  test('the way back opens it again and goes on, once', async () => {
    const at = server();
    const before = app(at);
    let end = '';
    before.window.turn = (url) => ((end = at.visit(url, { email: 'ola@example.com' })), 'open');
    void before.auth.signInWith('google', 'pl');
    while (!end) await settle();

    const window = Object.assign(phone(at), {});
    window.trip.value = before.window.trip.value;
    const { auth } = app(at, window);
    window.arrive(end);
    window.arrive(end);
    while (!auth.person()) await settle();
    // The screen comes to life a little later and still hears about it, once.
    const heard: ProviderEnd[] = [];
    auth.onProviderEnd((one) => heard.push(one));
    auth.onProviderEnd((one) => heard.push(one));
    await settle();
    assert.deepEqual(heard, [{ provider: 'google', intent: 'signIn', error: null }]);
    assert.equal(at.asked('token').length, 1);
    assert.equal(window.trip.value, null);
  });
  test('after a quarter of an hour the answer is worth nothing', async () => {
    const at = server();
    const before = app(at);
    let end = '';
    before.window.turn = (url) => ((end = at.visit(url, { email: 'ola@example.com' })), 'open');
    void before.auth.signInWith('google', 'pl');
    while (!end) await settle();
    const window = phone(at);
    window.trip.value = before.window.trip.value;
    const { auth } = app(at, window, memoryVault(), { now: before.clock.now + TRIP_MS + 1_000 });
    window.arrive(end);
    await settle();
    assert.equal(auth.person(), null);
    assert.equal(at.asked('token').length, 0);
  });
});

describe('ways into the account', () => {
  test('another address can be connected and taken off again; the person and the first session stay in order', async () => {
    const at = server();
    const ola = at.add('ola@example.com');
    const { auth, window } = await signedIn(at, ola, phone(at, { email: 'inna@example.com' }));
    const ways = await auth.connect('google', 'pl');
    assert.deepEqual(ways?.map((one) => [one.provider, one.connected?.email ?? null, one.removable]), [['google', 'inna@example.com', true], ['apple', null, false]]);
    assert.equal(auth.person(), ola.id);
    // The server is asked with the token of the person, and the session it replaced is closed.
    assert.match(at.asked('user/identities/authorize')[0]?.bearer ?? '', /^access-/);
    await settle();
    assert.equal(at.asked('logout').length, 1);
    assert.equal(window.trip.value, null);
    const left = await auth.disconnect('google');
    assert.ok(left.every((one) => one.connected === null));
    assert.deepEqual(ola.ways.map((one) => one.provider), ['email']);
  });
  test('a way that opens somebody else’s account is not taken from them', async () => {
    const at = server();
    const [ola, jan] = [at.add('ola@example.com'), at.add('jan@example.com', 'google')];
    const { auth } = await signedIn(at, ola, phone(at, { email: 'jan@example.com' }));
    assert.deepEqual(await refusal(auth.connect('google', 'pl'), 'conflict'), { reason: 'taken', id: null });
    assert.equal(auth.person(), ola.id);
    assert.equal(jan.ways.length, 1);
  });
  test('the last one stays', async () => {
    const at = server();
    const { auth } = await signedIn(at, at.add('ola@example.com', 'google'));
    assert.equal((await auth.ways())[0]?.removable, false);
    assert.deepEqual(await refusal(auth.disconnect('google'), 'conflict'), { reason: 'last_one', id: null });
    assert.equal(at.calls.filter((call) => call.path.startsWith('user/identities')).length, 0);
  });
  test('connecting switched off at the server says so', async () => {
    const at = server({ linking: false });
    const { auth, window } = await signedIn(at, at.add('ola@example.com'));
    assert.deepEqual(await refusal(auth.connect('apple', 'pl'), 'not_allowed'), { reason: 'off' });
    assert.equal(window.opened.length, 0);
  });
  test('nobody signed in: there is nothing to connect to', async () => {
    const { auth } = app(server());
    await refusal(auth.connect('google', 'pl'), 'not_signed_in');
    await refusal(auth.ways(), 'not_signed_in');
  });
  test('a hidden address of Apple is marked, and a connected way is listed although its button is gone', () => {
    const user = { identities: [{ provider: 'email', identity_id: '1', identity_data: { email: 'a@b.pl' }, created_at: 'x' }, { provider: 'apple', identity_id: '2', identity_data: { email: 'q7x@privaterelay.appleid.com' }, created_at: 'y' }] };
    assert.deepEqual(waysIn(user, []), [{ provider: 'apple', connected: { email: 'q7x@privaterelay.appleid.com', hidden: true, since: 'y' }, removable: true }]);
    assert.deepEqual(waysIn({}, []), []);
  });
});

describe('Apple is told when somebody leaves', () => {
  test('its permission is taken back once: when the way is disconnected or the account deleted', async () => {
    const at = server();
    at.add('ola@example.com');
    const { auth, vault } = app(at);
    await auth.signInWith('apple', 'pl');
    assert.match(vault.value ?? '', /apple-refresh/);
    await auth.disconnect('apple');
    assert.deepEqual(at.asked('/functions/v1/apple-revoke').map((call) => call.body), [{ token: 'apple-refresh' }]);
    assert.doesNotMatch(vault.value ?? '', /apple-refresh/);
    await auth.forgetApple();
    assert.equal(at.asked('/functions/v1/apple-revoke').length, 1);
  });
  test('signed in with Google there is nothing to take back', async () => {
    const at = server();
    const { auth } = app(at);
    await auth.signInWith('google', 'pl');
    await auth.forgetApple();
    assert.equal(at.asked('/functions/v1/apple-revoke').length, 0);
  });
});

describe('what the screen says', () => {
  test('every refusal of the server has its sentence', () => {
    const say = (code: string) => troubleOf(explainProvider(code, null));
    assert.deepEqual(
      ['user_banned', 'signup_disabled', 'identity_already_exists', 'single_identity_not_deletable', 'provider_email_needs_verification', 'flow_state_expired', 'over_request_rate_limit', 'unexpected_failure'].map(say),
      ['blocked', 'off', 'taken', 'last', 'unconfirmed', 'late', 'limit', 'failed'],
    );
    assert.equal(troubleOf(new ApiError('offline', {})), 'offline');
    assert.equal(troubleOf(new Error('x')), 'failed');
  });
  test('changing one’s mind is not a refusal, a refusal with a reason is', () => {
    assert.equal(refusalIn(new URLSearchParams('error=access_denied')), null);
    assert.equal(refusalIn(new URLSearchParams('error=user_cancelled_authorize')), null);
    assert.equal(refusalIn(new URLSearchParams('error=access_denied&error_code=user_banned'))?.code, 'not_allowed');
    assert.equal(refusalIn(new URLSearchParams('error=server_error'))?.code, 'server');
    // What the real server says word for word when an address stands in two accounts.
    const twice = refusalIn(new URLSearchParams('error=server_error&error_code=unexpected_failure&error_description=Multiple+accounts+with+the+same+email+address+in+the+same+linking+domain+detected:+default'));
    assert.equal(troubleOf(twice), 'taken');
    assert.equal(refusalIn(new URLSearchParams(''))?.code, 'server');
  });
  test('only the first name is offered', () => {
    const of = (user_metadata: unknown) => firstNameIn({ user_metadata });
    assert.equal(of({ given_name: 'Ola' }), 'Ola');
    assert.equal(of({ full_name: ' Jan  Maria Kowalski' }), 'Jan');
    for (const none of [null, {}, { name: 'ola@example.com' }, { name: 7 }, []]) assert.equal(of(none), null);
    assert.equal(of({ name: 'x'.repeat(90) })?.length, 40);
  });
  test('the surname has a field of its own', () => {
    const of = (user_metadata: unknown) => surnameIn({ user_metadata });
    assert.equal(of({ given_name: 'Ola', family_name: ' Nowak  Zając ' }), 'Nowak Zając');
    assert.equal(of({ full_name: ' Jan  Maria Kowalski' }), 'Kowalski');
    for (const none of [null, {}, { full_name: 'Ola' }, { given_name: 'Ola' }, { name: 'ola ola@example.com' }, { name: 7 }, []]) assert.equal(of(none), null);
    assert.equal(of({ family_name: 'x'.repeat(90) })?.length, 40);
  });
});
