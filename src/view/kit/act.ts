/**
 * What a button does while the world answers: it fills with light, then says "done", or says honestly that it did not
 * work and lets you try again. The answer is on the button, not in a bubble.
 *
 *   const ask = useAct(() => create.run({ … }), { busy: 'Pytamy', done: 'Zapytane na 20:00' });
 *   <Button act={ask}>Zapytaj o stolik</Button>
 *
 * The function may return the outcome of a mutation (`{ ok, error }`), any promise, or throw. `false`, and an outcome
 * without an error (the guest closed the sign-in sheet), mean "nothing happened": the button is itself again.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isApiError } from '../api/contract';
import { data } from '../api/hooks';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { copy } from './copy';

export type ActState = 'idle' | 'busy' | 'done' | 'fail' | 'off';
export interface ActWords {
  /** While it lasts: "Pytamy". */
  busy?: string;
  /** "Zapytane na 20:00". */
  done?: string;
  /** Default "Nie poszło. Jeszcze raz". May look at the error: `(e) => isApiError(e, 'no_table') ? 'Już zajęte' : undefined`. */
  fail?: string | ((error: unknown) => string | undefined);
}
export interface ActOptions extends ActWords {
  /** How long "done" stays, ms. Default 3200; `false` = for good, until `reset()`. */
  back?: number | false;
  /** `false`: works without a network (a contact saved on the phone, a copied address). */
  net?: boolean;
}
export interface Act<A extends unknown[] = []> {
  state: ActState;
  /** What the button says instead of its own word. */
  words: string | null;
  /** True when it worked. A second touch while it is busy, or done, does nothing. */
  run(...args: A): Promise<boolean>;
  reset(): void;
}

/** A busy face that blinks for a moment is worse than none. */
const LEAST_MS = 380;
const BACK_MS = 3200;

const outcomeOf = (value: unknown): { ok: boolean; error: unknown } => {
  if (value === false) return { ok: false, error: null };
  if (typeof value === 'object' && value !== null && 'ok' in value && typeof value.ok === 'boolean') return { ok: value.ok, error: 'error' in value ? value.error : null };
  return { ok: true, error: null };
};

export function useAct<A extends unknown[] = []>(work: (...args: A) => unknown, options: ActOptions = {}): Act<A> {
  const t = useT(copy);
  const [now, setNow] = useState<{ state: ActState; words: string | null }>({ state: 'idle', words: null });
  const latest = useRef({ work, options, t });
  useEffect(() => {
    latest.current = { work, options, t };
  });
  const live = useRef({ here: true, state: 'idle' as ActState, timer: 0 });
  useEffect(() => {
    const own = live.current;
    own.here = true;
    return () => {
      own.here = false;
      clearTimeout(own.timer);
    };
  }, []);
  const show = useCallback((state: ActState, words: string | null = null) => {
    live.current.state = state;
    if (live.current.here) setNow({ state, words });
  }, []);
  const reset = useCallback(() => {
    clearTimeout(live.current.timer);
    show('idle');
  }, [show]);
  const run = useCallback(
    async (...args: A): Promise<boolean> => {
      const own = live.current;
      if (own.state === 'busy' || own.state === 'done') return false;
      const { options: o, work: job, t: say } = latest.current;
      clearTimeout(own.timer);
      feel('dotyk');
      if (o.net !== false && !data.online) {
        show('off', say('actOff'));
        feel('odmowa');
        return false;
      }
      show('busy', o.busy ?? say('actBusy'));
      const since = performance.now();
      let ended: { ok: boolean; error: unknown };
      try {
        ended = outcomeOf(await job(...args));
      } catch (error) {
        ended = { ok: false, error };
      }
      const left = LEAST_MS - (performance.now() - since);
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
      if ((own.state as ActState) !== 'busy') return ended.ok;
      if (ended.ok) {
        const { done, back = BACK_MS } = latest.current.options;
        show('done', done ?? say('actDone'));
        feel('zgoda');
        if (back !== false) own.timer = window.setTimeout(() => show('idle'), back);
        return true;
      }
      if (ended.error === null || ended.error === undefined) {
        show('idle');
        return false;
      }
      const off = isApiError(ended.error, 'offline');
      const { fail } = latest.current.options;
      const ownWords = typeof fail === 'function' ? fail(ended.error) : fail;
      show(off ? 'off' : 'fail', off ? say('actOff') : (ownWords ?? say('actFail')));
      feel('odmowa');
      return false;
    },
    [show],
  );
  return useMemo(() => ({ ...now, run, reset }), [now, run, reset]);
}
