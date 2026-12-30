import { useEffect, useRef, useState } from 'react';
import { feel } from '../feel/feel';
import { useDrag } from '../motion/gestures';
import { clamp, onDraw, Spring, SPRINGS } from '../motion/spring';
import { Icon } from './icons';

export interface SlideProps {
  /** "Przesuń, żeby odebrać" */
  children: string;
  /** Called once when the knob has reached the end. `false` (or a promise of it) = refused: it goes back. */
  onDone(): unknown;
  /** What will happen, for a screen reader; a double tap of a reader or Enter does it. */
  label: string;
  busy?: boolean;
  disabled?: boolean;
}

/** Slide to confirm: the knob follows the finger, and past the end of the way it is done. */
export function Slide({ children, onDone, label, busy = false, disabled = false }: SlideProps) {
  const track = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const [x] = useState(() => new Spring(0, SPRINGS.recoil));
  const run = useRef({ from: 0, far: false, done: false });
  const way = () => Math.max(1, (track.current?.clientWidth ?? 0) - 56);
  useEffect(() => {
    const off = onDraw(() => {
      if (knob.current) knob.current.style.transform = x.p ? `translateX(${x.p.toFixed(1)}px)` : '';
      if (words.current) words.current.style.opacity = String(clamp(1 - (x.p / way()) * 1.4, 0, 1));
    });
    return () => {
      off();
      x.stop();
    };
  }, [x]);
  const home = () => {
    run.current.done = run.current.far = false;
    x.tune(SPRINGS.recoil).to(0);
  };
  const finish = () => {
    if (run.current.done || busy || disabled) return;
    run.current.done = true;
    x.tune(SPRINGS.recoil).to(way());
    feel('zgoda');
    void Promise.resolve(onDone()).then((ok) => ok === false && home(), home);
  };
  const drag = useDrag({
    axis: 'x',
    slop: 4,
    disabled: busy || disabled,
    onStart({ dx }) {
      if (run.current.done) return false;
      run.current.from = x.p - dx;
      feel('ugiecie');
      return true;
    },
    onMove({ dx }) {
      x.set(clamp(run.current.from + dx, 0, way()));
      const far = x.p > way() * 0.86;
      if (far !== run.current.far) feel((run.current.far = far) ? 'zatrzask' : 'przeskok');
    },
    onEnd({ vx, cancelled }) {
      if (!cancelled && x.p + vx * 0.1 > way() * 0.86) finish();
      else {
        feel('opor');
        home();
      }
    },
  });
  return (
    <div ref={track} className="k-slide" data-busy={busy || undefined} data-off={disabled || undefined} onPointerDown={drag.onPointerDown} style={drag.style}>
      <span ref={words} className="k-slide-words" aria-hidden="true">{children}</span>
      <span ref={knob} className="k-slide-knob"><Icon name="arrow" size={18} weight={2.4} /></span>
      {/* A finger slides; a keyboard and a screen reader press. */}
      <button type="button" className="k-sr" aria-label={label} disabled={disabled || busy} onClick={finish} />
    </div>
  );
}
