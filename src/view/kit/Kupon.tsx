import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { VenueKind } from '../api/contract';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { useDrag } from '../motion/gestures';
import { calm, clamp, onDraw, Spring, SPRINGS } from '../motion/spring';
import { barwa, type Barwa } from '../theme/tokens';
import { useAct } from './act';
import { BusyPin } from './Button';
import { copy } from './copy';
import type { Picture } from './okno/picture';
import { Rzecz } from './Rzecz';

export interface KuponProps {
  title: string;
  /** "Od poniedziałku do czwartku." */
  terms?: string;
  /** In points; 0 = free. */
  cost: number;
  /** How many points the guest has. `null` while nobody knows: then the server says. */
  have?: number | null;
  picture?: Picture;
  kind?: VenueKind;
  hue: Barwa;
  /** The code, once it is torn off. */
  code?: string | null;
  /** Tears it off for real. The stub falls only when this has worked. */
  onTear(): unknown;
  /** Too few points: how many are missing. By itself the coupon only says no and writes it on the stub. */
  onLack?(missing: number): void;
}

/** Pulled this far it is torn, px. Before that the paper holds. */
const TORN = 46;
const FALL_MS = 620;

/** A coupon whose stub with the price is torn off along the holes. A tap tears it too. */
export function Kupon({ title, terms, cost, have = null, picture, kind, hue, code, onTear, onLack }: KuponProps) {
  const t = useT(copy);
  const stub = useRef<HTMLButtonElement>(null);
  const [x] = useState(() => new Spring(0, SPRINGS.pop));
  const act = useAct(onTear, { back: false });
  const [fallen, setFallen] = useState(false);
  const [lack, setLack] = useState(0);
  const bites = useRef(0);
  const missing = have === null ? 0 : Math.max(0, cost - have);
  const mine = Boolean(code) && (fallen || act.state === 'idle');

  useLayoutEffect(() => {
    const off = onDraw(() => {
      if (stub.current) stub.current.style.transform = x.p ? `translate(${(x.p * 0.9).toFixed(1)}px, ${(Math.abs(x.p) * 0.12).toFixed(1)}px) rotate(${(x.p * 0.32).toFixed(2)}deg)` : '';
    });
    return () => {
      off();
      x.stop();
    };
  }, [x]);
  useEffect(() => {
    if (act.state === 'fail' || act.state === 'off') x.tune(SPRINGS.pop).to(0);
    if (act.state !== 'done') return;
    const from = x.p;
    x.stop();
    if (calm() || !stub.current) return setFallen(true);
    const fall = stub.current.animate(
      [
        { transform: `translate(${from * 0.9}px, ${from * 0.12}px) rotate(${from * 0.32}deg)`, opacity: 1 },
        { transform: `translate(${from + 26}px, -18px) rotate(16deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${from + 70}px, 240px) rotate(74deg)`, opacity: 0 },
      ],
      { duration: FALL_MS, easing: 'cubic-bezier(.3, 0, .7, 1)', fill: 'forwards' },
    );
    feel('stempel');
    fall.onfinish = () => setFallen(true);
    return () => fall.cancel();
  }, [act.state, x]);

  const tear = () => {
    if (act.state === 'busy' || act.state === 'done') return;
    if (missing) {
      feel('odmowa');
      setLack(missing);
      onLack?.(missing);
      return void x.tune(SPRINGS.pop).to(0, 300);
    }
    x.tune(SPRINGS.snap).to(TORN * 0.7);
    void act.run();
  };
  const drag = useDrag({
    axis: 'x',
    slop: 6,
    disabled: act.state === 'busy' || act.state === 'done',
    onStart: () => void (bites.current = 0),
    onMove({ dx }) {
      const pulled = clamp(dx, -8, 90);
      const bite = Math.floor(pulled / 9);
      if (bite > bites.current) {
        bites.current = bite;
        feel('przeskok');
      }
      x.set(pulled < TORN ? pulled * 0.55 : pulled);
    },
    onEnd({ dx, cancelled }) {
      if (!cancelled && dx > TORN) tear();
      else x.tune(SPRINGS.pop).to(0);
    },
  });
  const [before = '', after = ''] = t('lacks', { n: '|' }).split('|');
  const price = cost ? String(cost) : t('free');
  const wrong = act.state === 'fail' || act.state === 'off';
  return (
    <div className="kupon" {...barwa(hue)} data-mine={mine || undefined}>
      <div className="kupon-main">
        <b>{title}</b>
        {mine ? null : wrong ? <small role="alert">{act.words}</small> : terms ? <small>{terms}</small> : null}
        {mine ? <p className="kupon-code" role="status"><small>{t('code')}</small><b>{code}</b></p> : null}
      </div>
      <span className="kupon-thing"><Rzecz picture={picture ?? null} {...(kind && { kind })} size={104} /></span>
      {mine ? null : (
        <button ref={stub} type="button" className="kupon-stub" data-press="" aria-label={`${t('tear', { title })}, ${cost ? `${cost} ${t('points')}` : t('free')}${lack ? `. ${t('lacks', { n: lack })}` : ''}`} aria-busy={act.state === 'busy' || undefined} style={drag.style} onPointerDown={drag.onPointerDown} onClick={tear}>
          {act.state === 'busy' ? <BusyPin size={26} /> : lack ? <>{before.trim() ? <small>{before}</small> : null}<b>{lack}</b>{after.trim() ? <small>{after}</small> : null}</> : <><b data-word={cost ? undefined : ''}>{price}</b>{cost ? <small>{t('points')}</small> : null}</>}
        </button>
      )}
    </div>
  );
}
