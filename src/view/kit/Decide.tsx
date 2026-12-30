import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { Edges, outline, type Box, type Radii } from '../motion/body';
import { useDrag } from '../motion/gestures';
import { calm, clamp, onDraw, Spring, SPRINGS, wake } from '../motion/spring';
import type { Tone } from '../theme/tokens';
import { Block } from './Block';
import { FillContext, PackContext } from './context';
import { copy } from './copy';
import { Line } from './Stack';
import { Word } from './Word';

export type Side = 'yes' | 'no';
export interface DecideHandle {
  /** The same as the button. */
  choose(side: Side): void;
  /** Lets the card come back from the side it left to, after "Cofnij". */
  back(from: Side): void;
}
export interface DecideProps {
  /** Which thing is being decided. A new id brings the next card. */
  id: string;
  /** The card. */
  children: ReactNode;
  /** The verbs on the buttons, and on the colour that comes in from the side. */
  yes: string;
  no: string;
  /** The words after the decision: "Przyjęte". Default: the verbs. */
  yesDone?: string;
  noDone?: string;
  /** Called when the card has gone. If the call fails, return `false` (or a promise of it): the card comes back. */
  onDecide(side: Side): void | boolean | Promise<void | boolean>;
  tone?: Tone;
  yesTone?: Tone;
  noTone?: Tone;
  /** Colours of the cards that wait, shown as strips below. */
  waiting?: readonly Tone[];
  grow?: number;
  height?: number;
  disabled?: boolean;
  ref?: Ref<DecideHandle | null>;
}

const GAP = 6;
const R: Radii = [44, 44, 44, 44];
/** From here on letting go means it. */
const FAR = 0.42;
/** The card has gone, and until then it can be caught. */
const LEAVES_MS = 340;

/**
 * One thing, two ways out: to the right yes, to the left no, or a button. The answer takes from the card
 * exactly as much room as the finger gives it.
 */
export function Decide({ id, children, yes, no, yesDone, noDone, onDecide, tone = 'card', yesTone = 'yes', noTone = 'no', waiting = [], grow = 1, height, disabled = false, ref }: DecideProps) {
  const t = useT(copy);
  const room = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const answers = { yes: useRef<HTMLDivElement>(null), no: useRef<HTMLDivElement>(null) };
  const { yes: yesEl, no: noEl } = answers;
  const [d] = useState(() => new Spring(0, SPRINGS.decide));
  const [rise] = useState(() => new Spring(1, SPRINGS.decide));
  const [edges] = useState(() => new Edges());
  const state = useRef({ w: 0, h: 0, from: 0, side: 0, busy: false, flight: 0 });
  const decide = useRef(onDecide);
  decide.current = onDecide;
  const [said, setSaid] = useState('');

  useLayoutEffect(() => {
    const el = room.current;
    if (!el) return;
    const measure = () => {
      state.current.w = el.clientWidth;
      state.current.h = el.clientHeight;
      wake();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    let resting = false;
    const off = onDraw(() => {
      const { w, h } = state.current;
      const c = card.current;
      if (!c || !w) return;
      const still = d.still && d.p === 0 && rise.still && rise.p === 1 && edges.still;
      if (still && resting) return;
      resting = still;
      const a = clamp(Math.abs(d.p), 0, w);
      const right = d.p >= 0;
      const top = h * (1 - rise.p);
      const gap = Math.min(GAP, a, Math.max(0, w - a));
      const cut: Box = { x: right ? a + (a ? gap / 2 : 0) : 0, y: top, w: Math.max(0, w - a - gap / 2), h: h - top };
      c.toggleAttribute('data-moving', !still);
      c.style.clipPath = still ? '' : `path("${outline(cut, R, edges.bend)}")`;
      c.style.visibility = cut.w < 4.5 || cut.h < 4.5 ? 'hidden' : '';
      // The content goes along with the finger, half as fast: it is pushed, not carried away.
      if (face.current) face.current.style.transform = still ? '' : `translate(${(d.p * 0.5).toFixed(1)}px,${top.toFixed(1)}px)`;
      for (const [side, el2] of [['yes', yesEl.current], ['no', noEl.current]] as const) {
        if (!el2) continue;
        // The other colour never peeks out when the card swings a little past its place.
        const mine = (side === 'yes') === right && a > 12;
        el2.style.visibility = mine ? 'visible' : 'hidden';
        if (!mine) continue;
        const width = Math.max(0, a - gap / 2);
        const box: Box = { x: right ? 0 : w - width, y: 0, w: width, h };
        el2.style.clipPath = `path("${outline(box, R, edges.bend)}")`;
        const inner = el2.firstElementChild as HTMLElement;
        const s = width / w;
        inner.style.transform = `translate(${box.x.toFixed(1)}px,0) scale(${s.toFixed(4)},1)`;
        inner.style.opacity = String(clamp((s - 0.12) / 0.2, 0, 1));
      }
    });
    return () => {
      observer.disconnect();
      off();
    };
  }, [d, rise, edges, yesEl, noEl]);

  // The next card rises from the strips below.
  const shown = useRef(id);
  useLayoutEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    const s = state.current;
    d.set(0);
    s.busy = false;
    if (s.from) {
      d.set(s.from * s.w).to(0);
      s.from = 0;
      return;
    }
    rise.set(0.04).to(1);
    const timer = setTimeout(() => {
      feel('klocek');
      edges.hit(calm() ? 0 : 130, 60);
      wake();
    }, calm() ? 0 : 230);
    return () => clearTimeout(timer);
  }, [id, d, rise, edges]);

  const commit = useCallback(
    (side: Side, velocity = 0) => {
      const s = state.current;
      if (s.busy) return;
      s.busy = true;
      const dir = side === 'yes' ? 1 : -1;
      feel(side === 'yes' ? 'zgoda' : 'odmowa');
      setSaid(side === 'yes' ? (yesDone ?? yes) : (noDone ?? no));
      edges.hit(120, 220);
      d.tune(SPRINGS.decide).to(dir * (s.w + 8), velocity);
      const now = shown.current;
      const back = () => {
        if (shown.current !== now) return;
        s.busy = false;
        feel('opor');
        d.tune(SPRINGS.recoil).to(0);
      };
      s.flight = window.setTimeout(
        () => {
          s.flight = 0;
          void Promise.resolve(decide.current(side)).then((ok) => ok === false && back(), back);
        },
        calm() ? 200 : LEAVES_MS,
      );
    },
    [d, edges, yes, no, yesDone, noDone],
  );
  useImperativeHandle(ref, () => ({ choose: (side) => commit(side), back: (from) => void (state.current.from = from === 'yes' ? 1 : -1) }), [commit]);

  const start = useRef(0);
  const drag = useDrag({
    axis: 'x',
    disabled,
    onStart({ dx }) {
      const s = state.current;
      if (s.busy && !s.flight) return false;
      // Caught in flight, also after the answer while nothing has been sent yet: goes on from where it is.
      clearTimeout(s.flight);
      s.busy = false;
      s.flight = 0;
      start.current = d.p - dx;
      s.side = 0;
      feel('ugiecie');
      return true;
    },
    onMove({ dx }) {
      const s = state.current;
      const most = s.w * 0.94;
      d.set(clamp(start.current + dx, -most, most));
      const side = Math.abs(d.p) > s.w * 0.4 ? Math.sign(d.p) : 0;
      if (side !== s.side) {
        s.side = side;
        feel(side ? 'zatrzask' : 'przeskok');
      }
    },
    onEnd({ vx, cancelled }) {
      const s = state.current;
      const aim = d.p + vx * 0.18;
      if (!cancelled && Math.abs(aim) > s.w * FAR && Math.sign(aim) === Math.sign(d.p)) return commit(aim > 0 ? 'yes' : 'no', vx);
      d.tune(SPRINGS.recoil).to(0, vx);
      feel('opor');
    },
  });

  return (
    <div className="k-decide" style={{ '--grow': grow, ...(height !== undefined && { flex: 'none', height }) } as CSSProperties}>
      <PackContext value={null}>
        <FillContext value={true}>
          <div ref={room} className="k-decide-room" onPointerDown={drag.onPointerDown} style={drag.style}>
            {(['yes', 'no'] as const).map((side) => (
              <div key={side} ref={answers[side]} className="k-decide-answer" data-tone={side === 'yes' ? yesTone : noTone} aria-hidden="true" style={{ visibility: 'hidden' }}>
                <div className="k-decide-word"><Word align="middle" valign="middle">{side === 'yes' ? (yesDone ?? yes) : (noDone ?? no)}</Word></div>
              </div>
            ))}
            <div ref={card} className="k-decide-card" data-tone={tone}>
              <div ref={face} className="k-face k-decide-face">
                {children}
                <Line height={84}>
                  <Block tone={noTone} radius={34} pad="16px 18px" disabled={disabled} onPress={() => commit('no')}><Word align="middle" valign="middle" max={110}>{no}</Word></Block>
                  <Block tone={yesTone} radius={34} pad="16px 18px" disabled={disabled} onPress={() => commit('yes')}><Word align="middle" valign="middle" max={110}>{yes}</Word></Block>
                </Line>
              </div>
            </div>
          </div>
          {waiting.slice(0, 3).map((next, i) => <div key={i} className="k-strip" data-tone={next} />)}
        </FillContext>
      </PackContext>
      <span className="k-sr" role="status">{said && `${said}. ${t('undo')}?`}</span>
    </div>
  );
}
