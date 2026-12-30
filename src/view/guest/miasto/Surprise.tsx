/** "Nie wiem, wylosuj": names run through a card, slower and slower, and it lands on one open place. */
import { useEffect, useRef, useState } from 'react';
import type { LatLng, VenueCard } from '../../api/contract';
import { describeError, useAsk } from '../../api';
import { Button, feel, Icon, say } from '../../kit';
import { calm } from '../../motion';
import { useLocale, useT } from '../../i18n/core';
import { copy } from './copy';
import { VenueLine } from './rows';

interface Props {
  /** What is known already: names to run through, and who opens first when all is shut. */
  venues: readonly VenueCard[];
  /** On the screen already: drawing one of them would tell nothing new. */
  beside: readonly VenueCard[];
  near: LatLng | undefined;
  active: boolean;
}

/** The first pause between two names and the last one; twelve names in a little over a second. */
const FAST = 46;
const SLOW = 210;
const NAMES = 12;

type State = { step: 'idle' } | { step: 'spin'; name: string | null } | { step: 'landed'; venue: VenueCard };

const first = (venues: readonly VenueCard[]): VenueCard | undefined =>
  venues.filter((venue) => !venue.open.open && venue.open.opensAt).sort((a, b) => ((a.open.opensAt ?? '') < (b.open.opensAt ?? '') ? -1 : 1))[0];

export function Surprise({ venues, beside, near, active }: Props) {
  const t = useT(copy);
  const locale = useLocale();
  const ask = useAsk('venues.surprise');
  const [state, setState] = useState<State>({ step: 'idle' });
  const box = useRef<HTMLDivElement>(null);
  const had = useRef<string[]>([]);
  const run = useRef(0);

  // Leaving the screen forgets a running draw; what has been drawn stays for the way back.
  useEffect(() => {
    if (active) return;
    run.current++;
    setState((now) => (now.step === 'spin' ? { step: 'idle' } : now));
  }, [active]);
  useEffect(() => () => void run.current++, []);

  const roll = async () => {
    if (state.step === 'spin') return;
    const mine = ++run.current;
    const here = () => run.current === mine;
    const crowd = venues.filter((venue) => venue.open.open);
    setState({ step: 'spin', name: crowd[0]?.name ?? null });
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }));

    const draw = async (): Promise<VenueCard | null | undefined> => {
      const fresh = await ask.run({ ...(near && { near }), notIds: [...had.current, ...beside.map(({ id }) => id)] });
      if (fresh.ok && fresh.value) return fresh.value;
      const once = await ask.run({ ...(near && { near }), notIds: had.current });
      if (!once.ok) {
        if (here()) say(describeError(once.error, locale).title);
        return undefined;
      }
      if (once.value || !had.current.length) return once.value;
      had.current = [];
      if (here()) say(t('allSeen'));
      const again = await ask.run({ ...(near && { near }) });
      return again.ok ? again.value : undefined;
    };
    const answer = draw();
    if (!calm() && crowd.length > 1) {
      for (let i = 1; i <= NAMES; i++) {
        await new Promise((done) => setTimeout(done, FAST + (SLOW - FAST) * (i / NAMES) ** 2.4));
        if (!here()) return;
        feel('przeskok');
        setState({ step: 'spin', name: crowd[i % crowd.length]?.name ?? null });
      }
    }
    const drawn = await answer;
    if (!here()) return;
    if (drawn === undefined) return setState({ step: 'idle' });
    const venue = drawn ?? first(venues);
    if (!venue) {
      setState({ step: 'idle' });
      return void say(t('nightTitle'));
    }
    if (drawn) had.current = [...had.current, drawn.id];
    else say(t('nightTitle'));
    feel('zatrzask');
    setState({ step: 'landed', venue });
  };

  return (
    <div ref={box} className="c-roll" data-roll={state.step}>
      {state.step === 'spin' ? <p className="c-roll-card" role="status" aria-label={t('drawing')}><Icon name="sparks" size={18} /><b key={state.name}>{state.name ?? t('drawing')}</b></p> : null}
      {state.step === 'landed' ? <VenueLine venue={state.venue} /> : null}
      <Button look="quiet" icon="sparks" busy={state.step === 'spin'} onPress={() => void roll()}>{state.step === 'landed' ? t('another') : t('dunno')}</Button>
    </div>
  );
}
