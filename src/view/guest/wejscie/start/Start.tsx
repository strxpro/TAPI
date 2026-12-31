/** The first evening with the app: four scenes, four doors, an account, and then the city through the pin. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '../../../api/contract';
import { feel, PIN, say, windowPath, type Box } from '../../../kit';
import { calm, lerp, onDraw, smooth, Spring } from '../../../motion';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { gate, worlds } from '../../../shell/app';
import { copy } from '../copy';
import { Account } from './Account';
import { Doors, type Door } from './Doors';
import { Guide } from './Guide';
import { Opening } from './Opening';
import { finish } from './copy';
import './start.css';
import '../wejscie.css';

/** How it ended: with a tour of the real screens, or without. */
export type Ended = 'tour' | 'plain';
export interface StartProps {
  session: Session | undefined;
  onEnd(how: Ended): void;
  /** Only the four scenes, asked for from the settings. */
  only?: boolean;
}

export default function Start({ session, onEnd, only = false }: StartProps) {
  const t = useT(finish);
  const c = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<'guide' | 'doors'>('guide');
  const [under, setUnder] = useState(false);
  const [from, setFrom] = useState<Box | null>(null);
  const [again, setAgain] = useState(0);
  const [door, setDoor] = useState<Door | null>(null);
  const [inside, setInside] = useState<Exclude<Door, 'look'> | null>(null);
  const busy = useRef(false);

  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  /** The whole evening goes back into the pin, and around it stands the city. */
  const leave = useCallback((how: Ended, then?: () => void) => {
    const el = box.current;
    if (!el || busy.current) return;
    busy.current = true;
    const end = () => {
      onEnd(how);
      then?.();
    };
    if (calm()) return end();
    const { clientWidth: w, clientHeight: h } = el;
    const size = 74;
    const last = { x: w / 2 - size / 2, y: h * 0.6, w: size, h: size * PIN };
    const p = new Spring(1, { k: 120, c: 20 });
    const off = onDraw(() => {
      const at = p.p;
      if (at < 0.012) {
        off();
        p.stop();
        return end();
      }
      const now = { x: lerp(last.x, 0, at), y: lerp(last.y, 0, at), w: lerp(last.w, w, at), h: lerp(last.h, h, at) };
      el.style.clipPath = `path('${windowPath(now, smooth(at, 0.4, 0.97), 0)}')`;
    });
    p.to(0);
  }, [onEnd]);

  // Somebody who was signed in before this door existed has nothing to do at it.
  const mine = useRef(false);
  const signedIn = Boolean(session?.me);
  useEffect(() => {
    if (signedIn && !mine.current && !only) leave('plain');
  }, [signedIn, only, leave]);

  const toDoors = (pin: Box | null) => {
    if (only) return leave('plain');
    setFrom(pin);
    setUnder(true);
    setPart('doors');
  };
  const backToDoors = useCallback(() => { setInside(null); setDoor(null); mine.current = false; }, []);
  useEffect(() => (part === 'doors' && !inside ? onBack(() => { feel('cofnij'); setAgain(3); setUnder(false); setPart('guide'); }) : undefined), [part, inside]);

  const pick = (next: Door) => {
    if (door) return;
    setDoor(next);
    if (next === 'look') {
      setTimeout(() => leave('tour', () => say(t('guest'), { action: t('signIn'), undo: () => void gate.ask('account'), at: 'top' })), calm() ? 0 : 420);
      return;
    }
    mine.current = true;
    setTimeout(() => setInside(next), calm() ? 0 : 340);
  };
  return (
    <div ref={box} className="ws" tabIndex={-1}>
      {part === 'guide' || under ? <Guide at={again} onEnd={toDoors} onLeave={toDoors} onBackOut={only ? () => leave('plain') : undefined} /> : null}
      {part === 'doors' ? (
        <Opening from={from} onOpen={() => setUnder(false)}>
          <Doors open={door} onPick={pick} />
          {inside ? (
            <div className="ws-layer"><Account kind={inside} onBackOut={backToDoors} onDone={({ name, isNew, biz }) => leave(isNew && !biz ? 'tour' : 'plain', () => {
              if (biz) void worlds.enter('biz');
              else if (!isNew) say(c('welcome', { name }), { at: 'top' });
            })} /></div>
          ) : null}
        </Opening>
      ) : null}
    </div>
  );
}
