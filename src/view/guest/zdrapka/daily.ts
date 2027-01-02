/** What the card knows: today's surprise, whether the paint is off, and a guest's prize that waits for an account. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { data, useMutation, useOnline, useQuery, useSession, useTown } from '../../api';
import type { Daily, DailyPrize, DateKey, TownId } from '../../api/contract';
import { storage } from '../../feel/bridge';

const KEY = 'niespodzianka';
/** What somebody without an account has uncovered today. The server writes nothing down, so the phone remembers. */
interface Kept { date: DateKey; points: number }
function kept(): Kept | null {
  try {
    const it = JSON.parse(storage.get(KEY) ?? 'null') as Partial<Kept> | null;
    return it && typeof it.date === 'string' && typeof it.points === 'number' ? { date: it.date, points: it.points } : null;
  } catch {
    return null;
  }
}
const keep = (one: Kept | null) => void storage.set(KEY, one && JSON.stringify(one)).catch(() => {});

/**
 * The prize shown before there was an account moves to the account made the same day. Safe to call at any time and twice:
 * the server gives one prize a day and refuses nothing.
 */
export async function claimKept(town: TownId | undefined): Promise<void> {
  const mine = kept();
  const me = data.session()?.me;
  if (!mine || !me?.termsAccepted || me.blocked) return;
  const done = await data.write('daily.open', { guest: true, ...(town && { town }) }, {});
  if (done.ok) keep(null);
}

/** Without a connection the card waits and asks again by itself, ms. */
const AGAIN = [3_000, 6_000, 12_000, 30_000];

export interface DailyCard {
  status: 'loading' | 'error' | 'ready';
  /** A finger or a shake has been here: what comes back from the server already counts the prize in. */
  touched: boolean;
  /** As soon as the server has said it, also while the paint is still on. */
  prize: DailyPrize | null;
  /** The paint is off. */
  shown: boolean;
  /** It went off a moment ago, here, under this finger. */
  fresh: boolean;
  trouble: 'offline' | 'failed' | null;
  /** Days of seven, without today's until it is shown. */
  done: number;
  /** Nobody is signed in: the prize waits for an account. */
  waits: boolean;
  /** The first touch: the server decides. */
  touch(): void;
  /** Enough paint is gone. */
  uncover(): void;
  again(): void;
}

export function useDaily(active: boolean): DailyCard {
  const town = useTown().town.id;
  const session = useSession();
  const own = Boolean(session?.me?.termsAccepted && !session.me.blocked);
  const day = useQuery('daily.get', { town }, { enabled: active && session !== undefined });
  const open = useMutation('daily.open');
  const online = useOnline();
  const [touched, setTouched] = useState(false);
  const [off, setOff] = useState(false);
  const [answer, setAnswer] = useState<Daily | null>(null);
  const before = useRef(0);
  const tries = useRef(0);

  const today = day.data;
  const mine = today && !own ? kept() : null;
  const told: Daily | null = answer ?? (today && mine?.date === today.date ? { ...today, prize: { kind: 'points', points: mine.points }, waits: true, done: 1 } : (today ?? null));
  const shown = touched ? off && Boolean(answer) : Boolean(told?.prize);
  // What is refetched after the answer already counts today in: the seventh field waits for the finger.
  if (!touched && today) before.current = today.prize ? today.done - 1 : today.done;

  const ask = useCallback(async () => {
    const done = await open.run({ town });
    if (!done.ok) return;
    tries.current = 0;
    setAnswer(done.value);
    if (done.value.waits && done.value.prize?.kind === 'points') keep({ date: done.value.date, points: done.value.prize.points });
  }, [open.run, town]);
  const touch = useCallback(() => {
    if (touched) return;
    setTouched(true);
    void ask();
  }, [touched, ask]);

  const failed = open.error;
  useEffect(() => {
    if (!failed || !touched || answer || !active) return;
    if (failed.code !== 'offline') return;
    const timer = setTimeout(() => void ask(), online ? (AGAIN[Math.min(tries.current++, AGAIN.length - 1)] ?? 0) : 30_000);
    const now = () => void ask();
    window.addEventListener('online', now);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', now);
    };
  }, [failed, touched, answer, active, online, ask]);

  // Midnight: a new one, without leaving the screen.
  const next = told?.nextAt;
  const refetch = day.refetch;
  useEffect(() => {
    if (!next || !active) return;
    const wait = Date.parse(next) - data.serverNow() + 1_500;
    const timer = setTimeout(() => {
      setTouched(false);
      setOff(false);
      setAnswer(null);
      refetch();
    }, Math.min(Math.max(wait, 1_000), 2_000_000_000));
    return () => clearTimeout(timer);
  }, [next, active, refetch]);

  // An account was made: what was shown to the guest becomes its own.
  const date = today?.date;
  useEffect(() => {
    if (!own || !active || !date) return;
    const waiting = kept();
    if (!waiting) return;
    if (waiting.date !== date) return keep(null);
    setTouched(false);
    setAnswer(null);
    void claimKept(town);
  }, [own, active, date, town]);

  return {
    status: told || touched ? 'ready' : day.status === 'error' ? 'error' : 'loading',
    touched, prize: told?.prize ?? null, shown, fresh: shown && touched,
    trouble: answer || open.busy || !failed ? null : failed.code === 'offline' ? 'offline' : 'failed',
    done: shown ? (told?.done ?? 0) : before.current, waits: Boolean(shown && told?.waits && !own),
    touch, uncover: useCallback(() => setOff(true), []), again: useCallback(() => void (touched ? ask() : refetch()), [touched, ask, refetch]),
  };
}
