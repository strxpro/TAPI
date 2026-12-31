/**
 * „Google” and „Apple” for the screens. Two hooks: `useProviders` for whoever is coming in, `useWays` for the settings of
 * somebody who is in. Both draw what `providers` says and nothing else: it is empty until the owner has the keys.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { asApiError } from './client';
import { isApiError, type ApiError, type Id, type Locale, type Provider, type SignInWay } from './contract';
import { data } from './hooks';

/** What to say when it did not work. Somebody who closed the window is told nothing: that is not a failure. */
export type ProviderTrouble =
  | 'offline'
  /** The address opens another account, or the way does. */
  | 'taken'
  /** The company has not confirmed that the address is theirs. */
  | 'unconfirmed'
  /** They were away too long, or the answer had been used. */
  | 'late'
  | 'limit'
  | 'blocked'
  /** Switched off at the server. */
  | 'off'
  /** `disconnect`: the account stands on nothing else. */
  | 'last'
  | 'failed';

export function troubleOf(error: unknown): ProviderTrouble {
  const known = asApiError(error);
  if (isApiError(known, 'offline')) return 'offline';
  if (isApiError(known, 'conflict')) return known.details.reason === 'last_one' ? 'last' : 'taken';
  if (isApiError(known, 'invalid')) return 'unconfirmed';
  if (isApiError(known, 'expired')) return 'late';
  if (isApiError(known, 'limit')) return 'limit';
  if (isApiError(known, 'not_allowed')) return known.details.reason === 'blocked' ? 'blocked' : 'off';
  return 'failed';
}

interface Now {
  /** `away`: the window of the company is open or opening. `back`: the person is here again and the last request is on its way. */
  busy: { provider: Provider; step: 'away' | 'back' } | null;
  trouble: { provider: Provider; what: ProviderTrouble } | null;
}
const QUIET: Now = { busy: null, trouble: null };

/** One trip at a time. The last one started has the screen, whatever the earlier ones still answer. */
function useTrip(intent: 'signIn' | 'connect') {
  const [now, setNow] = useState(QUIET);
  const last = useRef(0);
  const run = useCallback(async <T>(provider: Provider, go: (onBack: () => void) => Promise<T>): Promise<T | null> => {
    const mine = ++last.current;
    const show = (next: Now) => void (last.current === mine && setNow(next));
    show({ busy: { provider, step: 'away' }, trouble: null });
    try {
      const done = await go(() => show({ busy: { provider, step: 'back' }, trouble: null }));
      show(QUIET);
      return done;
    } catch (error) {
      show({ busy: null, trouble: { provider, what: troubleOf(error) } });
      return null;
    }
  }, []);
  const cancel = useCallback(() => {
    last.current++;
    data.engine.auth.cancelProvider();
    setNow(QUIET);
  }, []);
  const clear = useCallback(() => setNow((before) => (before.trouble ? { ...before, trouble: null } : before)), []);
  useEffect(
    () => data.engine.auth.onProviderEnd((end) => {
      if (end.intent === intent && end.error) setNow({ busy: null, trouble: { provider: end.provider, what: troubleOf(end.error) } });
    }),
    [intent],
  );
  return { ...now, run, cancel, clear };
}

export interface Providers extends Now {
  providers: readonly Provider[];
  /** The demo: they lead to sample accounts, and that has to stand beside the buttons. */
  sample: boolean;
  /** The id of the person, `null` = closed, called off, or see `trouble`. Then the same as after the code: `me.termsAccepted`. */
  start(provider: Provider): Promise<Id | null>;
  cancel(): void;
  /** Takes the trouble off the screen, for example when the person turns to the e-mail. */
  clear(): void;
}
export function useProviders(locale: Locale): Providers {
  const { run, ...rest } = useTrip('signIn');
  const start = useCallback(async (provider: Provider) => (await run(provider, (onBack) => data.engine.auth.signInWith(provider, locale, onBack)))?.personId ?? null, [run, locale]);
  return { ...rest, providers: data.engine.auth.providers, sample: data.engine.mode === 'demo', start };
}
/** For the name field of the first form. */
export const suggestedName = (): string => data.engine.auth.suggestedName() ?? '';
export const suggestedSurname = (): string => data.engine.auth.suggestedSurname() ?? '';

export interface Ways extends Now {
  /** `null` = not read yet, or `error`. Empty = there is nothing to show here. */
  ways: SignInWay[] | null;
  error: ApiError | null;
  sample: boolean;
  connect(provider: Provider): Promise<boolean>;
  disconnect(provider: Provider): Promise<boolean>;
  cancel(): void;
  clear(): void;
  refetch(): void;
}
/** `on`: false = do not ask yet. */
export function useWays(locale: Locale, on = true): Ways {
  const { run, ...rest } = useTrip('connect');
  const [read, setRead] = useState<{ ways: SignInWay[] | null; error: ApiError | null }>({ ways: null, error: null });
  const alive = useRef(true);
  const refetch = useCallback(() => {
    data.engine.auth.ways().then(
      (ways) => void (alive.current && setRead({ ways, error: null })),
      (error: unknown) => void (alive.current && setRead((before) => ({ ways: before.ways, error: asApiError(error) }))),
    );
  }, []);
  useEffect(() => {
    alive.current = true;
    if (on) refetch();
    // Somebody who came back to an app that had been closed: the row changes when the last request is through.
    const off = data.engine.auth.onProviderEnd(() => on && refetch());
    return () => {
      alive.current = false;
      off();
    };
  }, [on, refetch]);

  const change = useCallback(
    async (provider: Provider, go: (onBack: () => void) => Promise<SignInWay[] | null>) => {
      const ways = await run(provider, go);
      if (!ways) return false;
      if (alive.current) setRead({ ways, error: null });
      data.invalidate(['session.get', 'account.devices']);
      return true;
    },
    [run],
  );
  const connect = useCallback((provider: Provider) => change(provider, (onBack) => data.engine.auth.connect(provider, locale, onBack)), [change, locale]);
  const disconnect = useCallback((provider: Provider) => change(provider, (onBack) => (onBack(), data.engine.auth.disconnect(provider))), [change]);
  return { ...rest, ...read, sample: data.engine.mode === 'demo', connect, disconnect, refetch };
}
