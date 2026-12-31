/** „Nie wiem, wylosuj”: asks for one open place that has not come up yet, while the table whirls. */
import { useEffect, useRef, useState } from 'react';
import type { LatLng, VenueCard } from '../../api/contract';
import { describeError, useAsk } from '../../api';
import { feel, say } from '../../kit';
import { calm } from '../../motion';
import { useLocale, useT } from '../../i18n/core';
import { copy } from './copy';

/** It whirls at least so long, ms: shorter would not look like a draw. */
const WHIRL_MS = 1_050;
const TOOTH_MS = 95;

export type Drawn = { step: 'idle' } | { step: 'spin' } | { step: 'landed'; venue: VenueCard };

const firstToOpen = (venues: readonly VenueCard[]): VenueCard | undefined =>
  venues.filter((venue) => !venue.open.open && venue.open.opensAt && !venue.alcohol).sort((a, b) => ((a.open.opensAt ?? '') < (b.open.opensAt ?? '') ? -1 : 1))[0];

export function useDraw(venues: readonly VenueCard[], near: LatLng | undefined, active: boolean): { drawn: Drawn; roll(): Promise<void>; away(): void } {
  const t = useT(copy);
  const locale = useLocale();
  const ask = useAsk('venues.surprise');
  const [drawn, setDrawn] = useState<Drawn>({ step: 'idle' });
  const had = useRef<string[]>([]);
  const run = useRef(0);

  // Leaving the screen forgets a running draw; what has been drawn stays for the way back.
  useEffect(() => {
    if (active) return;
    run.current++;
    setDrawn((now) => (now.step === 'spin' ? { step: 'idle' } : now));
  }, [active]);
  useEffect(() => () => void run.current++, []);

  const roll = async () => {
    if (drawn.step === 'spin') return;
    const mine = ++run.current;
    const here = () => run.current === mine;
    setDrawn({ step: 'spin' });
    const teeth = calm() ? 0 : window.setInterval(() => (here() ? feel('przeskok') : clearInterval(teeth)), TOOTH_MS);
    const pick = async (): Promise<VenueCard | null | undefined> => {
      const fresh = await ask.run({ ...(near && { near }), notIds: had.current });
      if (!fresh.ok) {
        if (here()) say(describeError(fresh.error, locale).title, { urgent: true });
        return undefined;
      }
      if (fresh.value || !had.current.length) return fresh.value;
      had.current = [];
      if (here()) say(t('allSeen'));
      const again = await ask.run({ ...(near && { near }) });
      return again.ok ? again.value : undefined;
    };
    const [found] = await Promise.all([pick(), new Promise((done) => setTimeout(done, calm() ? 0 : WHIRL_MS))]);
    clearInterval(teeth);
    if (!here()) return;
    const venue = found === undefined ? undefined : (found ?? firstToOpen(venues));
    if (!venue) {
      setDrawn({ step: 'idle' });
      if (found !== undefined) say(t('nightTitle'));
      return;
    }
    if (found) had.current = [...had.current, found.id];
    else say(t('nightTitle'));
    feel('zatrzask');
    setDrawn({ step: 'landed', venue });
  };
  return { drawn, roll, away: () => { run.current++; feel('cofnij'); setDrawn({ step: 'idle' }); } };
}
