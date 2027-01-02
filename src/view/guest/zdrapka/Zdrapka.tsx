/**
 * The scratch card: our pin, full of paint. A finger wipes the paint off, a shaken phone knocks it off from inside, and a
 * button does the same for a screen reader and for less motion. What is under it was decided by the server at the first touch.
 */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type Ref, type RefObject } from 'react';
import type { DailyPrize } from '../../api/contract';
import { covered, on } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, PIN, PinShape, pinPath, pressOf, Rzecz } from '../../kit';
import { BusyPin } from '../../kit/Button';
import { move as shift } from '../../motion/lift';
import { calm, onTick, Spring, SPRINGS, onDraw } from '../../motion/spring';
import { router } from '../../shell/app';
import { barwa, tones } from '../../theme';
import { rememberClaim } from '../rezerwacja/known';
import { copy } from './copy';
import type { DailyCard } from './daily';
import { firstScratch, Foil, Share, type Stroke } from './foil';
import { fly } from './lec';
import { Rattle } from './rattle';
import './zdrapka.css';

/** So much gone, and the rest falls off by itself. */
const ENOUGH = 0.5;
/** The third shake always opens it. */
const SHAKES = 3;
const CRUMBS = 14;
/** A tooth under the finger every so many px of scratching; a crumb every so many. */
const TOOTH = 17;
const CRUMB = 26;
/** The colour of the paint: far from the ground it lies on. */
const PAINT = 5;

export interface ZdrapkaHandle {
  shake(force: number): void;
  /** All at once: for the button. */
  open(): void;
}
export interface ZdrapkaProps {
  ref?: Ref<ZdrapkaHandle>;
  daily: DailyCard;
  /** Width of the pin, px. */
  size: number;
  /** On the glass now: only then is there a canvas. */
  live: boolean;
  /** On a page that scrolls a finger going up or down still scrolls. On a screen of its own everything scratches. */
  scrolls: boolean;
  /** The points have reached the face in the corner. */
  onHome?(): void;
}

export function Zdrapka({ ref, daily, size: w, live, scrolls, onHome }: ZdrapkaProps) {
  const t = useT(copy);
  const h = Math.round(w * PIN);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bump = useRef<HTMLSpanElement>(null);
  const foil = useRef<Foil | null>(null);
  const strokes = useRef<Stroke[]>([]);
  const share = useRef<Share | null>(null);
  const crumbs = useRef({ next: 0, far: 0, tooth: 0 });
  const shakes = useRef(0);
  /** The paint has let go: what is left of it falls. */
  const [loose, setLoose] = useState(false);
  const [hides, setHides] = useState(false);
  const [jolt] = useState(() => new Spring(0, SPRINGS.recoil));
  const { shown, prize, touch, uncover } = daily;
  const covers = !shown && !loose;

  // Another day, another size: new paint.
  useLayoutEffect(() => {
    if (shown) return;
    strokes.current = firstScratch(w);
    share.current = new Share(w, h);
    strokes.current.forEach((one) => share.current?.add(one));
    shakes.current = 0;
    setLoose(false);
    setHides(false);
  }, [shown, w, h]);

  // The canvas lives while it can be seen. What has been scratched is remembered as lines, so it can be painted again.
  useEffect(() => {
    const el = canvas.current;
    if (!live || !covers || !el) return;
    const { full, glow, deep } = tones(PAINT);
    const draw = () => {
      foil.current = new Foil(el, w, h);
      foil.current.paint({ base: full, light: glow, dark: deep }, strokes.current);
    };
    const free = () => {
      foil.current?.free();
      foil.current = null;
    };
    if (!covered()) draw();
    const off = on('covered', (event) => (event.covered ? free() : draw()));
    return () => {
      off();
      free();
    };
  }, [live, covers, w, h]);

  useEffect(() => {
    let moved = false;
    const off = onDraw(() => {
      if (!box.current || (jolt.still && !moved)) return;
      moved = !jolt.still;
      shift(box.current, moved ? `rotate(${jolt.p.toFixed(2)}deg)` : 'none');
    });
    return () => {
      off();
      jolt.stop();
    };
  }, [jolt]);

  const open = () => {
    if (loose || shown) return;
    touch();
    setLoose(true);
    feel('pekniecie');
    spray(w / 2, h * 0.45, CRUMBS);
    const fall = calm() ? null : canvas.current?.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.09)', opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' });
    if (!fall) return uncover();
    fall.onfinish = () => {
      fall.cancel();
      foil.current?.free();
      foil.current = null;
      uncover();
    };
  };

  const spray = (x: number, y: number, many: number, force = 1) => {
    if (calm()) return;
    const all = box.current?.querySelectorAll<HTMLElement>('.zd-crumb');
    if (!all?.length) return;
    for (let i = 0; i < many; i++) {
      const one = all[crumbs.current.next++ % all.length]!;
      const [aside, up, turn] = [(Math.random() - 0.5) * 130 * force, -20 - Math.random() * 60 * force, (Math.random() - 0.5) * 540];
      one.getAnimations().forEach((old) => old.cancel());
      one.animate(
        [
          { transform: `translate(${x}px, ${y}px) rotate(0deg)`, opacity: 1, easing: 'cubic-bezier(.2,.7,.5,1)' },
          { transform: `translate(${x + aside * 0.6}px, ${y + up}px) rotate(${turn * 0.5}deg)`, opacity: 1, offset: 0.35, easing: 'cubic-bezier(.5,0,.9,.6)' },
          { transform: `translate(${x + aside}px, ${y + 130}px) rotate(${turn}deg) scale(.6)`, opacity: 0 },
        ],
        { duration: 560 + Math.random() * 240 },
      );
    }
  };

  const wipe = (stroke: Stroke) => {
    strokes.current.push(stroke);
    foil.current?.scratch(stroke);
    const gone = share.current?.add(stroke) ?? 0;
    const far = Math.hypot(stroke[2] - stroke[0], stroke[3] - stroke[1]);
    const c = crumbs.current;
    if ((c.tooth += far) > TOOTH) {
      c.tooth = 0;
      feel('przeskok');
    }
    if ((c.far += far) > CRUMB) {
      c.far = 0;
      spray(stroke[2], stroke[3], 1, 0.7);
    }
    if (gone > ENOUGH) open();
  };

  /* ── the finger ── */
  const finger = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const place = (event: PointerEvent): [number, number] => {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  };
  const nail = w * 0.115;
  const down = (event: PointerEvent<HTMLElement>) => {
    if (!covers || finger.current || event.button) return;
    const [x, y] = place(event);
    finger.current = { id: event.pointerId, x, y, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const from = finger.current;
    if (!from || from.id !== event.pointerId || !covers) return;
    const [x, y] = place(event);
    if (!from.moved) {
      // A finger that only passes over on its way down the page does not open anything.
      if (Math.hypot(x - from.x, y - from.y) < 6) return;
      if (scrolls && Math.abs(y - from.y) > Math.abs(x - from.x)) return;
      from.moved = true;
      touch();
      setHides(true);
      feel('dotyk');
    }
    wipe([from.x, from.y, x, y, nail]);
    from.x = x;
    from.y = y;
  };
  const up = (event: PointerEvent<HTMLElement>) => {
    const from = finger.current;
    if (!from || from.id !== event.pointerId) return;
    finger.current = null;
    if (from.moved || event.type !== 'pointerup' || !covers) return;
    // A tap takes a bite, so nobody taps in vain.
    touch();
    feel('klocek');
    spray(from.x, from.y, 4);
    wipe([from.x, from.y, from.x, from.y, w * 0.2]);
  };

  /* ── the phone ── */
  const state = useRef({ covers, wipe, spray, open });
  state.current = { covers, wipe, spray, open };
  const small = w * 0.3;
  const rattle = useRef<{ it: Rattle; stop: (() => void) | null } | null>(null);
  useEffect(() => () => rattle.current?.stop?.(), []);
  useImperativeHandle(ref, () => ({
    open: () => state.current.open(),
    shake(force) {
      if (!state.current.covers) return;
      touch();
      setHides(false);
      shakes.current += 1;
      const last = shakes.current >= SHAKES;
      const reach = w / 2 - small / 2;
      let hits = 0;
      const it = new Rattle(reach, ({ x, y, hard }) => {
        hits += 1;
        if (hits > 5) return;
        const at = reach + small * 0.3;
        const [hx, hy] = [w / 2 + x * at, w / 2 + y * at];
        feel('klocek');
        state.current.spray(hx, hy, 3, 0.6 + hard);
        if (state.current.covers) state.current.wipe([hx, hy, hx - x * w * 0.12, hy - y * w * 0.12, w * (0.13 + hard * 0.06)]);
        if (last && hits === 3) state.current.open();
      });
      if (calm()) return state.current.open();
      const old = rattle.current;
      if (old) [it.x, it.y] = [old.it.x, old.it.y];
      old?.stop?.();
      it.shake(force);
      jolt.tune(SPRINGS.recoil).kick((shakes.current % 2 ? 1 : -1) * (140 + force * 160)).to(0);
      const now: { it: Rattle; stop: (() => void) | null } = { it, stop: null };
      now.stop = onTick((dt) => {
        const goes = it.step(dt);
        shift(bump.current, goes ? `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px) rotate(${it.turn.toFixed(1)}deg)` : 'none');
        return goes;
      });
      rattle.current = now;
    },
  }), [touch, w, small, jolt]);

  return (
    <div ref={box} className="zd" style={{ width: w, height: h }}>
      <div className="zd-paper" style={{ clipPath: `path('${pinPath(w, h)}')` }} />
      <div className="zd-in" style={{ height: w }} aria-live="polite">
        {shown && prize ? <Prize prize={prize} size={w} fresh={daily.fresh} waits={daily.waits} onHome={onHome} /> : loose ? <span className="zd-wait"><BusyPin size={44} /></span> : null}
      </div>
      {covers ? (
        <>
          <div className="zd-hand" data-own-drag="" role="img" aria-label={t('closed')} style={{ touchAction: scrolls ? 'pan-y' : 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <canvas ref={canvas} className="zd-foil" />
          </div>
          <span ref={bump} className="zd-bump" data-gone={hides || undefined} style={{ left: w / 2 - small / 2, top: w / 2 - (small * PIN) / 2, '--q': `${Math.round(small * 0.58)}px` } as CSSProperties} {...barwa(PAINT)}><i><PinShape size={small} /></i></span>
        </>
      ) : null}
      <span className="zd-crumbs" aria-hidden="true" {...barwa(PAINT)}>{Array.from({ length: CRUMBS }, (_, i) => <i key={i} className="zd-crumb" />)}</span>
    </div>
  );
}

function Prize({ prize, size, fresh, waits, onHome }: { prize: DailyPrize; size: number; fresh: boolean; waits: boolean; onHome?: (() => void) | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  const el = useRef<HTMLDivElement>(null) as RefObject<HTMLDivElement>;
  const home = useRef(onHome);
  home.current = onHome;
  // Out of the middle, a moment to read it, and off it goes.
  useEffect(() => {
    if (!fresh || waits || prize.kind !== 'points') return;
    let stop = () => {};
    const timer = setTimeout(() => { stop = fly(el.current, () => home.current?.()); }, calm() ? 0 : 1_050);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [fresh, waits, prize.kind]);
  const big = { fontSize: Math.round(size * 0.37) };
  if (prize.kind === 'points') {
    return <div ref={el} className="zd-prize" data-fresh={fresh || undefined}><b style={big}>+{prize.points}</b><span>{t('points', { count: prize.points })}</span></div>;
  }
  if (prize.kind === 'double') {
    return <div ref={el} className="zd-prize" data-fresh={fresh || undefined}><b style={big}>×2</b><span>{t(prize.usedAt ? 'doubled' : 'double')}</span></div>;
  }
  const { claim } = prize;
  const morph = `daily-${claim.id}`;
  return (
    <div ref={el} className="zd-prize" data-fresh={fresh || undefined} data-coupon="" data-morph={morph} {...barwa(claim.venue)}>
      <span className="zd-thing"><Rzecz picture={claim.venue.cover} kind={claim.venue.kind} size={Math.round(size * 0.42)} field /></span>
      <strong>{f.pick(claim.title)}</strong>
      <span>{claim.venue.name}</span>
      {claim.status === 'active' ? (
        <Button size="small" look="full" onPress={(press) => { rememberClaim(claim); router.push('guest.claim', { claimId: claim.id }, press); }}>{t('show')}</Button>
      ) : <em>{t(claim.status === 'used' ? 'used' : 'gone')}</em>}
    </div>
  );
}
