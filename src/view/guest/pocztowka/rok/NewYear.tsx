/** Twice a year a look at the calendar, on every other day nothing. The show is a pack of its own. */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useOpening } from '../../../shell/Boot';
import { greeted } from '../../../shell/Welcome';
import { yearOf } from './calendar';
import { toWish } from './year';

const Show = lazy(() => import('./Show'));
const ASK_MS = 700;

/** `ready`: the town is on the screen and nothing lies over it. */
export function NewYear({ ready, low }: { ready: boolean; low: number }) {
  const free = ready && !useOpening();
  const [year, setYear] = useState<number | null>(null);
  // A phone keeps the app open over midnight: the calendar is looked at again when somebody comes back to it.
  const [back, setBack] = useState(0);
  useEffect(() => {
    const came = () => setBack((n) => n + 1);
    document.addEventListener('visibilitychange', came);
    return () => document.removeEventListener('visibilitychange', came);
  }, []);
  useEffect(() => {
    if (!free || !yearOf(new Date())) return;
    // Somebody new is greeted first and shown around; the ice waits for the end of it.
    const look = () => { if (greeted()) setYear((now) => now ?? toWish(new Date())); };
    look();
    const timer = setInterval(look, ASK_MS);
    return () => clearInterval(timer);
  }, [free, back]);
  const end = useCallback(() => setYear(null), []);
  return free && year ? <Suspense fallback={null}><Show year={year} low={low} onEnd={end} /></Suspense> : null;
}
