/** The first evening with the app: a greeting, three steps to play with, and the city through the pin. The account is a door, not a wall. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { data } from '../../../api';
import type { Session } from '../../../api/contract';
import { feel, PIN, windowPath, type Box } from '../../../kit';
import { calm, lerp, onDraw, smooth, Spring } from '../../../motion';
import { router, worlds } from '../../../shell/app';
import { showWelcome, type After } from '../../../shell/Welcome';
import { barwa } from '../../../theme';
import { Poznaj } from '../../rejestracja/Poznaj';
import { Account } from './Account';
import { Guide } from './Guide';
import type { Flight, Spot } from './held';
import { DOOR_HUE, Hi, type Door } from './Hi';
import { Opening } from './Opening';
import './start.css';
import '../wejscie.css';

export interface StartProps {
  session: Session | undefined;
  /** Only what comes after a new account that was made in „Profil”. */
  after: After | undefined;
  onEnd(): void;
}

const until = (test: () => boolean): Promise<void> => new Promise((done) => {
  const look = () => {
    if (!test()) return;
    off();
    done();
  };
  const off = router.subscribe(look);
  look();
});
/** The colour between two worlds covers everything: nobody sees what goes and comes under it. */
const covered = () => until(() => !router.snapshot().transition);

/** „Mam lokal” leads where the same row in „Profil” does: what TAPI gives and what it costs. Whoever only looked in and turned back stands at the greeting again. */
async function toVenue(): Promise<void> {
  if ((await worlds.enter('biz')) !== 'entered') return;
  await covered();
  void until(() => router.world !== 'biz').then(covered).then(() => data.lack() === 'session' && showWelcome());
}

export default function Start({ session, after, onEnd }: StartProps) {
  const box = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<'hi' | 'guide' | 'after'>(after ? 'after' : 'hi');
  const [door, setDoor] = useState<Door | null>(null);
  const [inside, setInside] = useState<'have' | 'new' | null>(null);
  /** Every return to the greeting is a new one: the pin falls again. */
  const [visit, setVisit] = useState(0);
  /** The ice cream between the greeting and the guide: it is the same one, and it flies. */
  const [thing, setThing] = useState<Flight | null>(null);
  const onGlass = (spot: Spot | null): Flight | null => (spot && box.current ? { ...spot, room: { w: box.current.clientWidth, h: box.current.clientHeight } } : null);
  const busy = useRef(false);
  const name = session?.me?.name.trim() || null;

  // A question after the account takes the focus itself.
  useEffect(() => { if (!after) box.current?.focus({ preventScroll: true }); }, [visit, part]);
  /** The whole evening goes back into the pin, and around it stands the city. */
  const leave = useCallback((from: Box | null, hole = false) => {
    const el = box.current;
    if (!el || busy.current) return;
    busy.current = true;
    if (calm()) return onEnd();
    const { clientWidth: w, clientHeight: h } = el;
    const size = 74;
    const last = from ?? { x: w / 2 - size / 2, y: h * 0.6, w: size, h: size * PIN };
    const p = new Spring(1, { k: 120, c: 20 });
    const off = onDraw(() => {
      const at = p.p;
      if (at < 0.012) {
        off();
        p.stop();
        return onEnd();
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
    if (next === 'biz') return void setTimeout(() => void toVenue().then(onEnd), calm() ? 0 : 300);
    setTimeout(() => {
      if (next === 'have') return setInside(next);
      setThing(onGlass(from()));
      setPart('guide');
    }, calm() ? 0 : 300);
  };
  return (
    <div ref={box} className="ws" data-part={part} tabIndex={-1}>
      {part === 'after' ? (session?.me ? <Opening from={after?.from ?? null} onOpen={after?.onCovered}><Poznaj me={session.me} onEnd={() => leave(null)} /></Opening> : null) : part === 'hi' ? <Hi key={visit} name={name} venues={session?.flags.biz_signup !== false} open={door} back={thing} onPick={pick} onSkip={leave} />
        : <Guide thing={thing} onEnd={(from) => leave(from, true)} onLeave={leave} onAccount={name ? undefined : () => setInside('new')} onBackOut={(from) => { feel('cofnij'); greet(onGlass(from)); }} />}
      {inside ? (
        <div className="ws-layer ws-inside" {...barwa(DOOR_HUE.have)}><Account kind={inside} onBackOut={() => (inside === 'new' ? setInside(null) : greet())}
          // After a new account, and from the end of the guide, there is only the city left. Somebody we know is greeted by name.
          onDone={(isNew) => (isNew || inside === 'new' ? leave(null) : greet())} /></div>
      ) : null}
    </div>
  );
}
