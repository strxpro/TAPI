import { useEffect, useState } from 'react';
import { data } from '../../api';

/** The present minute by the server's clock. „Dziś” changes at midnight on an open screen too. */
export function useMinute(active: boolean): number {
  const [now, setNow] = useState(() => data.serverNow());
  useEffect(() => {
    if (!active) return;
    setNow(data.serverNow());
    const timer = setInterval(() => setNow(data.serverNow()), 15_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}
