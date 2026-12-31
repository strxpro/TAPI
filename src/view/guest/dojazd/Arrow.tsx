/** The arrow of the guide, one strip of rubber: it bends to where the street goes, and swings a little past. */
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Side } from '../../map/streets';
import { clamp, onDraw, Spring } from '../../motion';

const BEND: Record<Side | 'ahead', number> = { ahead: 0, 'half-left': -42, left: -90, 'half-right': 42, right: 90, back: 176 };
const RUBBER = { k: 150, c: 9.5 } as const;

export function Arrow({ side, near }: { side: Side | 'ahead'; /** The turn is right here: it stretches. */ near: boolean }) {
  const line = useRef<SVGPathElement>(null);
  const rim = useRef<SVGPathElement>(null);
  const bend = useRef(new Spring(BEND[side], RUBBER));
  const long = useRef(new Spring(near ? 1 : 0, RUBBER));
  useEffect(() => void bend.current.to(BEND[side]), [side]);
  useEffect(() => void long.current.to(near ? 1 : 0), [near]);
  useLayoutEffect(() => {
    const draw = () => {
      const path = shape(bend.current.p, long.current.p, Math.abs(bend.current.t) > 130);
      line.current?.setAttribute('d', path);
      rim.current?.setAttribute('d', path);
    };
    draw();
    const stop = onDraw(draw);
    return () => (stop(), bend.current.stop(), long.current.stop());
  }, []);
  return <svg className="gd-arrow" viewBox="0 0 120 120" aria-hidden="true"><path ref={rim} /><path ref={line} /></svg>;
}

/** `round`: only a real „turn around” goes all the way back; a swing past a corner does not. */
function shape(bent: number, near: number, round: boolean): string {
  const degrees = round ? bent : clamp(bent, -118, 118);
  const a = (degrees * Math.PI) / 180;
  const reach = 34 + 8 * near;
  const back = round && Math.abs(degrees) > 118;
  // The knee stays, the tip goes round it.
  const [kx, ky] = [60 - Math.sin(a) * 13, back ? 34 : 62];
  const tip = back ? { x: kx + Math.sign(degrees) * 46, y: 78 } : { x: kx + Math.sin(a) * reach + Math.sin(a) * 6, y: ky - Math.cos(a) * reach };
  const [hx, hy] = back ? [0, 1] : [Math.sin(a), -Math.cos(a)];
  const wing = 21 + 3 * near;
  const side = (turn: number) => {
    const w = Math.atan2(hy, hx) + turn;
    return `${(tip.x - Math.cos(w) * wing).toFixed(1)} ${(tip.y - Math.sin(w) * wing).toFixed(1)}`;
  };
  const body = back ? `M${kx} 104V${ky + 12}C${kx} ${ky - 16} ${tip.x} ${ky - 16} ${tip.x} ${ky + 12}V${tip.y}` : `M${kx.toFixed(1)} 104V${(ky + 14).toFixed(1)}Q${kx.toFixed(1)} ${ky.toFixed(1)} ${tip.x.toFixed(1)} ${tip.y.toFixed(1)}`;
  return `${body}M${side(0.74)}L${tip.x.toFixed(1)} ${tip.y.toFixed(1)}L${side(-0.74)}`;
}
