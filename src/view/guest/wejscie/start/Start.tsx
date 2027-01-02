/**
 * The first evening with the app: a greeting, four moves to try, and the city. The account is a door, not a wall. Everything slides sideways,
 * and a finger brings the last page back; at the end the whole of it goes up like a curtain.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { data } from '../../../api';
import type { Session } from '../../../api/contract';
import { usedStep } from '../../../api/usage';
import { feel } from '../../../kit';
import { calm, onDraw, Spring } from '../../../motion';
import { router, worlds } from '../../../shell/app';
import { showWelcome, type After } from '../../../shell/Welcome';
import { Poznaj } from '../../rejestracja/Poznaj';
import { beginFirst } from '../first';
import { Account } from './Account';
import { Guide } from './Guide';
import { DOOR_HUE, Hi, type Door } from './Hi';
import { Pages, usePages } from './Pages';
import './start.css';
import '../wejscie.css';

export interface StartProps {
  session: Session | undefined;
  /** Only the questions after a new account that was made in „Profil”. */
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

type Part = 'hi' | 'guide' | 'account' | 'after';
/** The colour behind each part is the colour of its first page: the door opens into it. */
const HUES: Record<Part, number> = { hi: 37, guide: DOOR_HUE.start, account: DOOR_HUE.have, after: DOOR_HUE.have };
const CURTAIN = { k: 120, c: 22 };

export default function Start({ session, after, onEnd }: StartProps) {
  const box = useRef<HTMLDivElement>(null);
  const pages = usePages<Part>(() => (after ? 'after' : 'hi'));
  const { at, over, go, back, swap } = pages;
  const [door, setDoor] = useState<Door | null>(null);
  const [kind, setKind] = useState<'have' | 'new'>('have');
  /** The greeting has been seen: on the way back it only stands there. */
  const seen = useRef(false);
  const busy = useRef(false);
  const name = session?.me?.name.trim() || null;

  /** 0: over the app, 1: gone over its upper edge. */
  const curtain = useCallback((from: number, to: number, done: () => void) => {
    const el = box.current;
    if (!el || calm()) return done();
    const p = new Spring(from, CURTAIN);
    el.style.willChange = 'transform';
    const off = onDraw(() => {
      el.style.transform = `translate3d(0,${(p.p * 101).toFixed(3)}%,0)`;
      if (Math.abs(p.p - to) > 0.004) return;
      off();
      p.stop();
      el.style.willChange = el.style.transform = '';
      if (to) el.style.visibility = 'hidden';
      done();
    });
    p.to(to);
  }, []);
  const leave = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    curtain(0, -1, onEnd);
  }, [curtain, onEnd]);
  // Opened over „Profil”: it comes up from below, and only then the sheet under it goes.
  useEffect(() => { if (after) curtain(1, 0, () => after.onCovered()); }, []);
  // A question after the account takes the focus itself.
  useEffect(() => { if (at === 'hi') { box.current?.focus({ preventScroll: true }); usedStep('hi'); beginFirst(); } }, [at]);

  const pick = (next: Door) => {
    if (door) return;
    setDoor(next);
    seen.current = true;
    setTimeout(() => {
      if (next === 'city') return leave();
      if (next === 'biz') return void toVenue().then(onEnd);
      if (next === 'have') setKind('have');
      swap(next === 'have' ? 'account' : 'guide');
      setDoor(null);
    }, calm() ? 0 : next === 'city' ? 420 : 300);
  };
  const greet = () => { feel('cofnij'); setDoor(null); back('hi'); };
  /** What lies to the left of the account: the door it was opened by. */
  const beforeAccount = (): void => {
    if (kind === 'have') return greet();
    feel('cofnij');
    back('guide');
  };
  const before = (part: Part): Part | null => (part === 'guide' ? 'hi' : part === 'account' ? (kind === 'have' ? 'hi' : 'guide') : null);
  return (
    <div ref={box} className="ws" tabIndex={-1} style={after && !calm() ? { transform: 'translate3d(0,101%,0)' } : undefined}>
      <Pages pages={pages} hue={(part) => HUES[part]} before={before} onBack={() => (at === 'account' ? beforeAccount() : greet())}>{(part) => {
        switch (part) {
          case 'hi':
            return <Hi name={name} venues={session?.flags.biz_signup !== false} open={door} still={seen.current} onPick={pick} onSkip={leave} />;
          case 'guide':
            return <Guide atEnd={over === 'account' || at === 'account'} covered={at !== 'guide'} onEnd={leave} onAccount={name ? undefined : () => { setKind('new'); go('account'); }} onBackOut={greet} />;
          case 'account':
            // After a new account, and from the end of the guide, there is only the city left. Somebody we know is greeted by name.
            return <Account kind={kind} onBackOut={beforeAccount} onDone={(isNew) => (isNew || kind === 'new' ? leave() : greet())} />;
          case 'after':
            return session?.me ? <Poznaj me={session.me} onEnd={leave} /> : null;
        }
      }}</Pages>
    </div>
  );
}
