/**
 * The data client in React.
 *
 *   const venue = useQuery('venues.get', { id });
 *   if (venue.status === 'loading') return <Skeleton />;
 *   if (venue.status === 'error') return <Problem error={venue.error} onRetry={venue.refetch} />;
 *   venue.data                                   // `venue.old`: say that it is from before
 *
 *   const save = useMutation('saves.set', { optimistic: (change, { venueId, saved }) => change('venues.get', …) });
 *   const done = await save.run({ venueId, saved: true });
 *   if (done.ok) …                               // done.error === null: closed the sign-in sheet
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { isFace } from '../config/face';
import { DataClient, asApiError, isHiccup, keyOf, type Outcome, type ReadOptions, type ReadState, type WriteOptions } from './client';
import {
  type ApiError,
  type ArgsOf,
  type Id,
  type Iso,
  type Locale,
  type MediaRef,
  type Page,
  type ReadName,
  type ResultOf,
  type Session,
  type WriteName,
} from './contract';
import { RESEND_MS, codeToType, type Sent } from './session';
import { NOTE } from './storage';

/** The one data client of the app. `startApi()` connects it. */
export const data = new DataClient();

const NOTHING: ReadState<never> = { status: 'loading', data: undefined, error: null, refreshing: true, old: false, at: null };
type Optional<M extends ReadName, O> = Record<never, never> extends ArgsOf<M> ? [args?: ArgsOf<M>, options?: O] : [args: ArgsOf<M>, options?: O];

/** Arguments that say the same are the same object, however often the screen is drawn. */
function useSame<T>(value: T, key: string): T {
  const [same, setSame] = useState({ value, key });
  if (same.key === key) return same.value;
  setSame({ value, key });
  return value;
}

/* ═════════════════════════════════════════════════════════════════════ reading ═══ */

export interface QueryOptions extends ReadOptions {
  /** `false`: do not ask yet. What we remember is shown, otherwise it stays `loading`. */
  enabled?: boolean;
  /** While new arguments load, keep showing the answer to the old ones (`refreshing` is true). */
  keepPrevious?: boolean;
}
export type Query<T> = ReadState<T> & {
  /** Asks now. Resolves when the answer is on the screen. */
  refetch: () => Promise<void>;
};

function useRead<M extends ReadName>(method: M, given: ArgsOf<M>, options: QueryOptions, paged: boolean): ReadState<ResultOf<M>> {
  const { enabled = true, keepPrevious = false, staleMs, pollMs } = options;
  const args = useSame(given, keyOf(method, given));
  const subscribe = useCallback(
    (notify: () => void) =>
      enabled
        ? data.watch(method, args, { ...(staleMs === undefined ? {} : { staleMs }), ...(pollMs === undefined ? {} : { pollMs }) }, notify, paged)
        : () => {},
    [method, args, enabled, staleMs, pollMs, paged],
  );
  const state = useSyncExternalStore(subscribe, () => data.peek(method, args, paged), () => NOTHING as ReadState<ResultOf<M>>);
  const [last, setLast] = useState(state);
  if (keepPrevious && state.status === 'ready' && state !== last) setLast(state);
  return keepPrevious && state.status === 'loading' && last.status === 'ready' ? { ...last, refreshing: true } : state;
}

export function useQuery<M extends ReadName>(method: M, ...[given, options = {}]: Optional<M, QueryOptions>): Query<ResultOf<M>> {
  const args = (given ?? {}) as ArgsOf<M>;
  const state = useRead(method, args, options, false);
  const same = useSame(args, keyOf(method, args));
  const refetch = useCallback(() => data.refetch(method, same), [method, same]);
  return { ...state, refetch };
}

type PagedName = { [M in ReadName]: ResultOf<M> extends Page<unknown> ? M : never }[ReadName];
export type Pages<T> = Query<T> & {
  hasMore: boolean;
  loadingMore: boolean;
  /** Why the next page did not come. The rows already on the screen stay. */
  moreError: ApiError | null;
  loadMore: () => Promise<void>;
};

/** A list read by pages, as one list: `pages.data.items`. Call `loadMore` near the end of it. */
export function usePages<M extends PagedName>(method: M, ...[given, options = {}]: Optional<M, QueryOptions>): Pages<ResultOf<M>> {
  const args = (given ?? {}) as ArgsOf<M>;
  const state = useRead(method, args, options, true);
  const same = useSame(args, keyOf(method, args));
  const [more, setMore] = useState<{ of: unknown; busy: boolean; error: ApiError | null }>({ of: same, busy: false, error: null });
  const now = more.of === same ? more : { of: same, busy: false, error: null };
  const asking = useRef(false);
  const refetch = useCallback(() => data.refetch(method, same, true), [method, same]);
  const loadMore = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setMore({ of: same, busy: true, error: null });
    try {
      await data.loadMore(method, same);
      setMore({ of: same, busy: false, error: null });
    } catch (error) {
      setMore({ of: same, busy: false, error: asApiError(error) });
    } finally {
      asking.current = false;
    }
  }, [method, same]);
  const page = state.data as Page<unknown> | undefined;
  return { ...state, refetch, hasMore: Boolean(page?.cursor), loadingMore: now.busy, moreError: now.error, loadMore };
}

/** `undefined` until the first answer. `session.me === null` = nobody is signed in. */
export const useSession = (): Session | undefined => useQuery('session.get').data;

/** False while the server cannot be reached. The demo is always reachable. */
export const useOnline = (): boolean => useSyncExternalStore(useCallback((notify) => data.subscribe(notify), []), () => data.online, () => true);

/* ═════════════════════════════════════════════════════════════════════ writing ═══ */

export interface MutationOptions<M extends WriteName> extends WriteOptions<M> {
  onSuccess?: (value: ResultOf<M>, args: ArgsOf<M>) => void;
  /** Not called when the person closed the sign-in sheet. */
  onError?: (error: ApiError, args: ArgsOf<M>) => void;
}
export interface Mutation<M extends WriteName> {
  /** Never rejects. */
  run: (...args: Record<never, never> extends ArgsOf<M> ? [args?: ArgsOf<M>] : [args: ArgsOf<M>]) => Promise<Outcome<ResultOf<M>>>;
  busy: boolean;
  /** Of the last try, until the next one or `reset`. */
  error: ApiError | null;
  data: ResultOf<M> | undefined;
  reset: () => void;
}

export function useMutation<M extends WriteName>(method: M, options: MutationOptions<M> = {}): Mutation<M> {
  const [state, setState] = useState<{ busy: number; error: ApiError | null; data: ResultOf<M> | undefined }>({ busy: 0, error: null, data: undefined });
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const run = useCallback(
    async (given?: ArgsOf<M>) => {
      const args = (given ?? {}) as ArgsOf<M>;
      const { optimistic, reason } = latest.current;
      setState((before) => ({ ...before, busy: before.busy + 1, error: null }));
      const outcome = await data.write(method, args, { optimistic, reason });
      setState((before) => ({ busy: before.busy - 1, error: outcome.ok ? null : outcome.error, data: outcome.ok ? outcome.value : before.data }));
      if (outcome.ok) latest.current.onSuccess?.(outcome.value, args);
      else if (outcome.error) latest.current.onError?.(outcome.error, args);
      return outcome;
    },
    [method],
  );
  const reset = useCallback(() => setState((before) => ({ busy: before.busy, error: null, data: undefined })), []);
  return { run: run as Mutation<M>['run'], busy: state.busy > 0, error: state.error, data: state.data, reset };
}

export interface Ask<M extends ReadName> {
  /** Never rejects. A question that needs an account opens the sheet like a write does. */
  run: (...args: Record<never, never> extends ArgsOf<M> ? [args?: ArgsOf<M>] : [args: ArgsOf<M>]) => Promise<Outcome<ResultOf<M>>>;
  busy: boolean;
  error: ApiError | null;
  data: ResultOf<M> | undefined;
  reset: () => void;
}

/** A question asked by a button and not by opening a screen: "zaskocz mnie", a scanned coupon, a new plan. */
export function useAsk<M extends ReadName>(method: M): Ask<M> {
  const [state, setState] = useState<{ busy: boolean; error: ApiError | null; data: ResultOf<M> | undefined }>({ busy: false, error: null, data: undefined });
  const last = useRef(0);
  const run = useCallback(
    async (given?: ArgsOf<M>) => {
      const number = ++last.current;
      setState((before) => ({ ...before, busy: true, error: null }));
      const outcome = await data.ask(method, (given ?? {}) as ArgsOf<M>);
      // A newer question is on its way: this answer is not what the person is waiting for.
      if (number === last.current) setState((before) => ({ busy: false, error: outcome.ok ? null : outcome.error, data: outcome.ok ? outcome.value : before.data }));
      return outcome;
    },
    [method],
  );
  const reset = useCallback(() => {
    last.current++;
    setState({ busy: false, error: null, data: undefined });
  }, []);
  return { run: run as Ask<M>['run'], ...state, reset };
}

/* ═════════════════════════════════════════════════════════════════════ sign-in ═══ */

/** `T`: whose account it is, or the new address. */
export interface CodeSteps<T> {
  step: 'email' | 'code';
  /** Where the code went. */
  email: string;
  /** Only in the demo, where no e-mail goes out. */
  shownCode: string | null;
  /** When "wyślij jeszcze raz" may be pressed. Use `useCountdown(resendAt)`. */
  resendAt: Iso | null;
  busy: 'send' | 'verify' | null;
  error: ApiError | null;
  /** Also the button "wyślij jeszcze raz": without an address it goes to the same one. True = the code is on its way. */
  send: (email?: string) => Promise<boolean>;
  /** `null` = see `error`. */
  verify: (code: string) => Promise<T | null>;
  /** Back to the address. */
  change: () => void;
}
export type SignIn = CodeSteps<Id>;

interface CodeKind<T> {
  /** Where the phone remembers that a code is on its way. */
  note: string;
  send(email: string, locale: Locale): Promise<{ resendAt: Iso; shownCode: string | null }>;
  verify(email: string, code: string): Promise<T>;
}
const SIGN_IN: CodeKind<Id> = {
  note: NOTE.code,
  send: (email, locale) => data.engine.auth.sendCode(email, locale),
  verify: async (email, code) => (await data.engine.auth.verifyCode(email, code)).personId,
};
const NEW_EMAIL: CodeKind<string> = {
  note: NOTE.newEmail,
  send: (email, locale) => data.engine.auth.changeEmail(email, locale),
  async verify(email, code) {
    const changed = await data.engine.auth.confirmEmail(email, code);
    data.invalidate(['session.get', 'account.devices', 'inbox.list']);
    return changed.email;
  },
};

/** The two steps of the sheet: an address, then six digits. Comes back to the digits after a trip to the mail app. */
export const useSignIn = (locale: Locale): SignIn => useCode(SIGN_IN, locale);
/** The same two steps for somebody who is signed in: a new address of the account. `verify` gives it back when it is done. */
export const useNewEmail = (locale: Locale): CodeSteps<string> => useCode(NEW_EMAIL, locale);

/** `kind` is one of the two above and never changes. */
function useCode<T>(kind: CodeKind<T>, locale: Locale): CodeSteps<T> {
  type State = Pick<SignIn, 'step' | 'email' | 'shownCode' | 'resendAt' | 'busy' | 'error'>;
  const [state, setState] = useState<State>(() => {
    const sent = data.notes ? codeToType(data.notes, data.engine.mode, undefined, kind.note) : null;
    const waiting = sent?.waiting ?? false;
    return {
      step: waiting ? 'code' : 'email', email: sent?.email ?? '', shownCode: (waiting && sent?.shown) || null, busy: null, error: null,
      resendAt: sent && waiting ? new Date(data.toServer(sent.at + RESEND_MS)).toISOString() : null,
    };
  });
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });
  const busy = useRef(false);

  const send = useCallback(
    async (email = latest.current.email) => {
      if (busy.current) return false;
      busy.current = true;
      setState((before) => ({ ...before, email, busy: 'send', error: null }));
      try {
        const { resendAt, shownCode } = await kind.send(email, locale);
        // The live client keeps this by itself.
        if (shownCode !== null) void data.notes?.set(kind.note, JSON.stringify({ email: email.trim().toLowerCase(), at: Date.now(), shown: shownCode } satisfies Sent));
        setState({ step: 'code', email: email.trim(), shownCode, resendAt, busy: null, error: null });
        return true;
      } catch (error) {
        setState((before) => ({ ...before, busy: null, error: asApiError(error) }));
        return false;
      } finally {
        busy.current = false;
      }
    },
    [kind, locale],
  );
  const verify = useCallback(async (code: string) => {
    if (busy.current) return null;
    busy.current = true;
    setState((before) => ({ ...before, busy: 'verify', error: null }));
    try {
      const done = await kind.verify(latest.current.email, code);
      if (data.engine.mode === 'demo') void data.notes?.set(kind.note, null);
      setState((before) => ({ ...before, busy: null }));
      return done;
    } catch (error) {
      setState((before) => ({ ...before, busy: null, error: asApiError(error) }));
      return null;
    } finally {
      busy.current = false;
    }
  }, [kind]);
  const change = useCallback(() => setState((before) => ({ ...before, step: 'email', shownCode: null, error: null })), []);
  return { ...state, send, verify, change };
}

/* ═══════════════════════════════════════════════════════════════════ small things ═══ */

/** Milliseconds left by the clock of the server, drawn again every second. 0 when it is over or there is no moment. */
export function useCountdown(until: Iso | null | undefined): number {
  const end = (until && Date.parse(until)) || 0;
  const [, tick] = useState(0);
  const left = Math.max(0, end - data.serverNow());
  const running = left > 0;
  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setTimeout>;
    // On the edge of a second, so two countdowns on one screen change together.
    const next = () => {
      const rest = end - data.serverNow();
      timer = setTimeout(() => {
        tick((n) => n + 1);
        next();
      }, Math.max(16, rest % 1000 || 1000));
    };
    next();
    return () => clearTimeout(timer);
  }, [end, running]);
  return left;
}

const addresses = new Map<MediaRef, string>();

/** A face drawn in the app is no file: the phone turns its recipe into one small picture, once, and only then loads what draws. */
const addressOf = (ref: MediaRef): Promise<string> =>
  isFace(ref) ? import('../guest/awatar/draw').then(({ addressOfFace }) => addressOfFace(ref)) : data.engine.media.url(ref);

/** The address of a picture for `<img src>`. `null` while it is being found, `error` when it is gone. */
export function useMedia(ref: MediaRef | null | undefined): { url: string | null; error: ApiError | null } {
  type Found = { ref: MediaRef; url: string | null; error: ApiError | null };
  const [found, setFound] = useState<Found | null>(null);
  const known = useMemo(() => (ref ? addresses.get(ref) : undefined), [ref]);
  useEffect(() => {
    if (!ref || known) return;
    let here = true;
    let missed = false;
    const find = () => {
      missed = false;
      addressOf(ref).then(
        (url) => {
          // The address of a private file dies within minutes: the engine keeps those, with their time.
          if (!ref.startsWith('private/')) addresses.set(ref, url);
          if (here) setFound({ ref, url, error: null });
        },
        (thrown: unknown) => {
          if (!here) return;
          const error = asApiError(thrown);
          missed = isHiccup(error);
          setFound({ ref, url: null, error });
        },
      );
    };
    find();
    // A picture lost in a cellar comes back by itself with the connection.
    const off = data.subscribe(() => missed && data.online && find());
    return () => {
      here = false;
      off();
    };
  }, [ref, known]);
  if (known) return { url: known, error: null };
  return found && found.ref === ref ? { url: found.url, error: found.error } : { url: null, error: null };
}
