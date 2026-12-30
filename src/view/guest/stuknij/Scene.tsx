/** The stand above, the phone below. `near`: they touch. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Word } from '../../kit';
import { useT } from '../../i18n/core';
import { onDraw, Spring, SPRINGS, wake } from '../../motion';
import { pairOf } from '../../theme';
import { copy } from './copy';
import './stuknij.css';

interface Props {
  near: boolean;
  /** Where the phone comes from: below the edge, or from where the last screen left it. */
  waiting?: boolean;
  /** Rises when the stand has answered: both give a little. */
  hit?: number;
  onTouch?(): void;
  /** What stands between them while the phone is away. */
  children?: ReactNode;
  /** Part of the height the stand takes. */
  stand?: number;
  peek?: number;
}

export function Scene({ near, waiting = false, hit = 0, onTouch, children, stand = 0.25, peek = 0.2 }: Props) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const between = useRef<HTMLDivElement>(null);
  const [{ up, squeeze }] = useState(() => ({ up: new Spring(waiting ? 0 : -0.55, SPRINGS.tap), squeeze: new Spring(1, SPRINGS.edge) }));
  const height = useRef(0);
  const touched = useRef(onTouch);
  touched.current = onTouch;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let wasNear = false;
    const draw = () => {
      const h = height.current;
      const far = h * (1 - peek);
      const touch = h * stand + 5;
      const p = up.p;
      if (phone.current) phone.current.style.transform = `translateY(${(far + (touch - far) * p).toFixed(1)}px) scale(${(2 - squeeze.p).toFixed(4)},${squeeze.p.toFixed(4)})`;
      if (plate.current) plate.current.style.transform = `scale(${(2 - squeeze.p).toFixed(4)},${squeeze.p.toFixed(4)})`;
      if (between.current) between.current.style.opacity = String(Math.max(0, Math.min(1, 1 - p * 2.6)));
      if (p > 0.97 && !wasNear) {
        wasNear = true;
        touched.current?.();
      } else if (p < 0.5) wasNear = false;
    };
    const watch = new ResizeObserver(() => {
      height.current = el.clientHeight;
      draw();
    });
    height.current = el.clientHeight;
    draw();
    watch.observe(el);
    const off = onDraw(draw);
    return () => {
      watch.disconnect();
      off();
      up.stop();
      squeeze.stop();
    };
  }, [up, squeeze, stand, peek]);
  useEffect(() => void up.to(near ? 1 : 0), [near, up]);
  useEffect(() => {
    if (hit) squeeze.kick(-2.6);
    wake();
  }, [hit, squeeze]);

  return (
    <div ref={box} className="tap-scene" style={{ '--stand': `${stand * 100}%`, '--peek': `calc(${peek} * 100cqh)` } as CSSProperties}>
      <div ref={plate} className="tap-stand" data-share="word" aria-hidden="true" style={{ background: pairOf('action', 'light')[1] }}><Word align="middle" valign="middle">tapi</Word></div>
      <div ref={between} className="tap-between">{children}</div>
      <div ref={phone} className="tap-phone" aria-hidden="true" style={{ background: pairOf('active', 'light')[1] }}><i /><Word align="middle" valign="middle">{t('you')}</Word></div>
    </div>
  );
}
