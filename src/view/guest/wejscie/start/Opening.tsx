/** The next screen seen through the pin: the window grows from where the pin stood until it is the whole screen. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { windowPath, type Box } from '../../../kit';
import { calm, lerp, onDraw, smooth, Spring } from '../../../motion';

const GROWS = { k: 95, c: 17.5 };
export function Opening({ from, onOpen, className, children }: { from: Box | null; onOpen?: (() => void) | undefined; className?: string; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const open = useRef(onOpen);
  open.current = onOpen;
  useLayoutEffect(() => {
    const layer = el.current;
    if (!layer || !from) {
      open.current?.();
      return;
    }
    if (calm()) {
      // It only fades in, over what was there before: that goes when this can be seen whole.
      let here = true;
      void Promise.allSettled(layer.getAnimations().map(({ finished }) => finished)).then(() => here && open.current?.());
      return () => { here = false; };
    }
    const part = new Spring(0, GROWS);
    const { clientWidth: w, clientHeight: h } = layer;
    let off = (): void => undefined;
    const draw = () => {
      const p = part.p;
      if (p > 0.996) {
        off();
        part.stop();
        layer.style.clipPath = '';
        open.current?.();
        return;
      }
      const now = { x: lerp(from.x, 0, p), y: lerp(from.y, 0, p), w: lerp(from.w, w, p), h: lerp(from.h, h, p) };
      layer.style.clipPath = `path('${windowPath(now, smooth(p, 0.42, 0.98), 0)}')`;
    };
    off = onDraw(draw);
    draw();
    part.to(1);
    return () => {
      off();
      part.stop();
    };
  }, []);
  return <div ref={el} className={`ws-layer ${className ?? ''}`}>{children}</div>;
}
