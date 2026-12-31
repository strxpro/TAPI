/** The first evening with the app: a greeting, eight steps to play with, and the city through the pin. The account is a door, not a wall. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '../../../api/contract';
import { feel, PIN, say, windowPath, type Box } from '../../../kit';
import { calm, lerp, onDraw, smooth, Spring } from '../../../motion';
import { useT } from '../../../i18n/core';
import { gate, router, worlds } from '../../../shell/app';
import { barwa } from '../../../theme';
import { Account } from './Account';
import { finish } from './copy';
import { Guide } from './Guide';
import type { Flight, Spot } from './held';
import { DOOR_HUE, Hi, type Door } from './Hi';
import './start.css';
import '../wejscie.css';

export interface StartProps {
  session: Session | undefined;
  onEnd(): void;
}

/** Whoever already runs a venue lands on its desk: the one named here is opened over it. */
async function toVenue(venueId?: string): Promise<void> {
  if (venueId) return void worlds.enter('biz', { venueId });
  if ((await worlds.enter('biz')) === 'entered' && router.screen.name !== 'biz.start') router.push('biz.start');
}

export default function Start({ session, onEnd }: StartProps) {
  const t = useT(finish);
  const box = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<'hi' | 'guide'>('hi');
  const [door, setDoor] = useState<Door | null>(null);
  const [inside, setInside] = useState<'have' | 'biz' | null>(null);
  /** Every return to the greeting is a new one: the pin falls again. */
  const [visit, setVisit] = useState(0);
  /** The ice cream between the greeting and the guide: it is the same one, and it flies. */
  const [thing, setThing] = useState<Flight | null>(null);
  const onGlass = (spot: Spot | null): Flight | null => (spot && box.current ? { ...spot, room: { w: box.current.clientWidth, h: box.current.clientHeight } } : null);
  const busy = useRef(false);
  const name = session?.me?.name.trim() || null;

  useEffect(() => box.current?.focus({ preventScroll: true }), [visit, part]);
  /** The whole evening goes back into the pin, and around it stands the city. */
  const leave = useCallback((from: Box | null, then?: () => void, hole = false) => {
    const el = box.current;
    if (!el || busy.current) return;
    busy.current = true;
    const end = () => {
      onEnd();
      then?.();
    };
    if (calm()) return end();
    const { clientWidth: w, clientHeight: h } = el;
    const size = 74;
    const last = from ?? { x: w / 2 - size / 2, y: h * 0.6, w: size, h: size * PIN };
    const p = new Spring(1, { k: 120, c: 20 });
    const off = onDraw(() => {
      const at = p.p;
      if (at < 0.012) {
        off();
        p.stop();
        return end();
      }
      if (hole) {
        // The other way round: the pin is a hole in the colours, and the city comes through it.
        const open = 1 - at;
        const pin = windowPath({ x: lerp(last.x, 0, open), y: lerp(last.y, 0, open), w: lerp(last.w, w, open), h: lerp(last.h, h, open) }, smooth(open, 0.45, 0.98), 0);
        el.style.clipPath = `path(evenodd, 'M0 0H${w}V${h}H0Z${pin}')`;
        return;
      }
      const now = { x: lerp(last.x, 0, at), y: lerp(last.y, 0, at), w: lerp(last.w, w, at), h: lerp(last.h, h, at) };
      el.style.clipPath = `path('${windowPath(now, smooth(at, 0.4, 0.97), 0)}')`;
    });
    p.to(0);
  }, [onEnd]);
  const asGuest = () => { if (!name) say(t('guest'), { action: t('signIn'), undo: () => void gate.ask('account'), at: 'bottom' }); };

  const greet = useCallback((from: Flight | null = null) => {
    setThing(from);
    setInside(null);
    setDoor(null);
    setPart('hi');
    setVisit((n) => n + 1);
  }, []);
  const pick = (next: Door, from: () => Spot | null) => {
    if (door) return;
    setDoor(next);
    if (next === 'city') return void setTimeout(() => leave(null), calm() ? 0 : 420);
    setTimeout(() => {
      if (next !== 'start') return setInside(next);
      setThing(onGlass(from()));
      setPart('guide');
    }, calm() ? 0 : 300);
  };
  return (
    <div ref={box} className="ws" tabIndex={-1}>
      {part === 'hi' ? <Hi key={visit} name={name} open={door} back={thing} onPick={pick} onSkip={(from) => leave(from, asGuest)} />
        : <Guide thing={thing} onEnd={(from) => leave(from, () => say(t('bye'), { at: 'bottom' }), true)} onLeave={(from) => leave(from, asGuest)} onBackOut={(from) => { feel('cofnij'); greet(onGlass(from)); }} />}
      {inside ? (
        <div className="ws-layer ws-inside" {...barwa(DOOR_HUE[inside])}><Account kind={inside} onBackOut={() => greet()} onDone={({ isNew, biz, venueId }) => {
          if (biz) return leave(null, () => void toVenue(venueId));
          // The registration has already said hello and „Zaczynajmy”.
          if (isNew) {
            setInside(null);
            setDoor(null);
            setThing(null);
            return setPart('guide');
          }
          greet();
        }} /></div>
      ) : null}
    </div>
  );
}
