/**
 * The data of the app. Screens import everything from here:
 *
 *   import { useQuery, useMutation, useProblem } from '../../api';
 *
 * `main.tsx` calls `startApi` once and waits for it before the first render. It picks one engine for the whole
 * life of the view: live, or the demo with the "Pokaz" mark. Changing the engine starts the view again, so
 * sample data and real data can never meet on one screen.
 */
import { providersFor } from '../config/login';
import { app, boot, login, native, notify, on, storage, vault } from '../feel/bridge';
import type { GateReason } from '../shell/sheets';
import { leave, leftByChoice } from './goodbye';
import type { Api, CallArgs, MethodName, ResultOf, Session } from './contract';
import { data } from './hooks';
import { LiveAuth, reasonFor, type Project, type SessionNeed } from './session';
import { NOTE, type Notes, type Vault } from './storage';

export { data, useAsk, useCountdown, useMedia, useMutation, useNewEmail, useOnline, usePages, useQuery, useSession, useSignIn } from './hooks';
export type { Ask, CodeSteps, Mutation, MutationOptions, Pages, Query, QueryOptions, SignIn } from './hooks';
export type { Change, Outcome, ReadState } from './client';
export { useTalk, useTalkDraft, useUnsent, type TalkOptions, type TalkScreen } from './useTalk';
export { canForward, mentionsIn, readersOf, tally, wordsOf, type LocalDraft, type LocalOption, type SendMore, type TalkEvent, type TalkItem } from './talk';
export { countPins, districtAt, highlight, metresBetween, minutesByBike, minutesOnFoot, type Here, type PinCounts } from './nearby';
export { useNearAlert, useNearWatch, type NearSwitch } from './useNear';
export { TOWNS_CREDIT, useTown, useTownLocale, useTownSearch, type TownInUse } from './towns/useTown';
export type { TownFound, TownSource } from './towns/choice';
export { currencyIn, FIRST_TOWN } from './towns/first';
export { listsOnPhone, moveCollections } from './moveCollections';
export { describeError, useProblem, type Problem } from './errors';
export type { Lack, SessionNeed } from './session';
export { suggestedName, suggestedSurname, useProviders, useWays, type Providers, type ProviderTrouble, type Ways } from './useProviders';
export { ApiError, isApiError } from './contract';
export { toUtc, toVenueTime, venueToday, isRealTime, type VenueTime } from './time';

/* ═══════════════════════════════════════════════════════════════════ the choice ═══ */

export interface EngineInfo {
  mode: 'live' | 'demo';
  /** Why it is the demo; `null` when live. */
  why: 'not_configured' | 'unreachable' | 'chosen' | null;
  /** There is a real server to go to: show the way out of the demo. */
  canGoLive: boolean;
}

/** An answer has to come within this time for the first visit to be a live one. */
const PROBE_MS = 2_500;

/** What the probe has already read. */
let first: Session | null = null;
let info: EngineInfo = { mode: 'demo', why: 'not_configured', canGoLive: false };
/** Does not change while the view lives. */
export const engineInfo = (): EngineInfo => info;

const notes: Notes = { get: storage.get, set: storage.set };
const secret: Vault = {
  get: vault.getItem,
  set: (value) => (value === null ? vault.removeItem() : vault.setItem('session', value)),
};

/** From the phone when it says so, otherwise what was built in. Only encrypted, except this very computer. */
export function projectFrom(...sources: unknown[]): Project | null {
  for (const source of sources) {
    if (typeof source !== 'object' || source === null) continue;
    const { url, key } = source as Record<string, unknown>;
    if (typeof url !== 'string' || typeof key !== 'string' || !url || !key) continue;
    try {
      const { protocol, hostname, origin } = new URL(url);
      if (protocol === 'https:' || (protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1'))) return { url: origin, key };
    } catch {
      // Not an address: the next source.
    }
    console.warn('the address of the server is not usable', url);
  }
  return null;
}

/** The first answer of the server, `null` when it does not come or is broken. */
async function reach(engine: Api): Promise<Session | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PROBE_MS);
  });
  // A hotel page that answers everything with 200 is not our server.
  const answer = engine.call('session.get').then((session) => (typeof session?.now === 'string' ? session : null), () => null);
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

export interface StartOptions {
  /** Loads the demo engine. Called only when it is needed. */
  demo: () => Promise<Api> | Api;
}

export async function startApi({ demo }: StartOptions): Promise<Api> {
  const built = { url: process.env.EXPO_PUBLIC_SUPABASE_URL, key: process.env.EXPO_PUBLIC_SUPABASE_KEY };
  const project = projectFrom((boot as { backend?: unknown }).backend, built);
  const engine = await choose(project, demo);
  listenToPhone(engine);
  await data.use(engine, notes);
  if (first && data.person === null) data.set('session.get', {}, first);
  if (engine.mode === 'live' && project) {
    const remember = () => {
      if (data.session()) void notes.set(NOTE.seen, project.url);
      return data.session() !== undefined;
    };
    if (notes.get(NOTE.seen) !== project.url && !remember()) {
      const off = data.subscribe(() => remember() && off());
    }
  }
  return through(engine);
}

async function choose(project: Project | null, demo: StartOptions['demo']): Promise<Api> {
  const pretend = async (why: EngineInfo['why']): Promise<Api> => {
    info = { mode: 'demo', why, canGoLive: project !== null };
    return demo();
  };
  if (!project) return pretend('not_configured');
  if (notes.get(NOTE.engine) === 'demo') return pretend('chosen');
  const auth = new LiveAuth({
    ...project, vault: secret, notes, toServer: (at) => data.toServer(at),
    login: { ...login, providers: providersFor(boot.platform), open: (url, back) => login.open(url, back), onReturn: (listener) => on('login', ({ url }) => listener(url)) },
  });
  // The client of the server is not even read by the phone in the demo.
  const { createLive } = await import('./live');
  const live = createLive({ ...project, auth });
  await auth.ready;
  // Whoever has been here before gets the real app also in a cellar: old answers and "no connection", never samples.
  const known = auth.person() !== null || notes.get(NOTE.seen) === project.url;
  if (!known) {
    first = await reach(live);
    if (!first) return pretend('unreachable');
  }
  on('active', ({ active }) => active && auth.wake());
  info = { mode: 'live', why: null, canGoLive: false };
  return live;
}

function listenToPhone(engine: Api): void {
  on('active', ({ active }) => data.setActive(active));
  if (engine.mode !== 'live') return;
  window.addEventListener('online', () => data.networkChanged(true));
  window.addEventListener('offline', () => data.networkChanged(false));
}

/** The engine for whoever calls it directly: with the memory refreshed after writes, and the connection watched. */
function through(engine: Api): Api {
  return {
    ...engine,
    call: <M extends MethodName>(method: M, ...[args, options]: CallArgs<M>): Promise<ResultOf<M>> => data.call(method, (args ?? {}) as never, options),
    demo: engine.demo && {
      stands: () => engine.demo?.stands() ?? Promise.resolve([]),
      async reset() {
        await engine.demo?.reset();
        data.clear();
      },
    },
  };
}

/** "Zobacz pokaz" on the sign-in sheet, "Wróć do prawdziwej aplikacji" in the demo. The view starts again. */
export async function switchEngine(to: 'demo' | 'live'): Promise<void> {
  await notes.set(NOTE.engine, to === 'demo' ? 'demo' : null);
  data.setActive(false);
  app.restart();
}

/* ══════════════════════════════════════════════════════════════════ the account ═══ */

/**
 * Does `action` with an account. When there is none it asks for one (see `onSessionNeeded`) and then goes on
 * where it stopped. `undefined` = the person closed the sheet. `useMutation` and `useAsk` do it by themselves.
 */
export const requireSession = <T>(action: () => Promise<T> | T, reason: GateReason = 'account'): Promise<T | undefined> => data.gate.run(action, reason);

/** For the shell: `gate.listen(onSessionNeeded)`. It opens the sheet and calls `resume` or `cancel`. */
export const onSessionNeeded = (listener: (need: SessionNeed) => void): (() => void) => data.gate.listen(listener);

export { reasonFor };

export { leftByChoice };

/** Signs out, also without a connection. The next person on this phone gets no notifications of the last one. */
export async function signOut(): Promise<void> {
  leave();
  if (native && data.engine.mode === 'live') {
    const forget = async () => {
      const push = await notify.token();
      if (push.token) await data.call('push.unregister', { token: push.token });
    };
    await Promise.race([forget().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3_000))]);
  }
  await data.engine.auth.signOut();
}
