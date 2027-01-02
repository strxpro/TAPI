import type { CSSProperties } from 'react';
import type { Box } from '../../motion/body';
import { lerp } from '../../motion/spring';

/**
 * The pin of the logo: a wide arch above, a point below. One shape at every size: the dot of the "i", a mark on the
 * map, a face, a window as big as the screen.
 */
export type { Box } from '../../motion/body';

/** Height of the shortest pin, in widths: the one of the logo. A window may be taller, up to about 1.9. */
export const PIN = 23 / 22;
/** The part of a circle's radius a curve needs to look like a circle. */
const ROUND = 0.5523;

/** Seven corners of a curve with their handles, always in the same order, so a pin can turn into a screen point by point. */
export type Points = readonly number[];

export function pinPts({ x, y, w, h }: Box): Points {
  const r = w / 2;
  const cx = x + r;
  const right = x + w;
  const bottom = y + h;
  // The arch may be as long as it likes, the point always has the logo's proportions.
  const side = Math.max(y + r, bottom - (r * 12) / 11);
  const tip = bottom - side;
  const q = r * ROUND;
  const soft = r * 0.035;
  return [
    x, y + r, x, y + r - q, cx - q, y, cx, y, cx + q, y, right, y + r - q, right, y + r,
    right, side, right, side + tip * 0.6, cx + r * 0.1, bottom - soft, cx, bottom, cx - r * 0.1, bottom - soft, x, side + tip * 0.6, x, side,
  ];
}

export function boxPts({ x, y, w, h }: Box, corner = 0): Points {
  const cx = x + w / 2;
  const right = x + w;
  const bottom = y + h;
  const r = Math.min(corner, w / 2, h / 2);
  const q = r * (1 - ROUND);
  return [
    x, y + r, x, y + q, x + q, y, cx, y, right - q, y, right, y + q, right, y + r,
    right, bottom - r, right, bottom - q, right - q, bottom, cx, bottom, x + q, bottom, x, bottom - q, x, bottom - r,
  ];
}

export const mixPts = (a: Points, b: Points, part: number): Points => a.map((v, i) => lerp(v, b[i] ?? v, part));

export function pathOf(p: Points): string {
  const at = (i: number) => `${p[i]!.toFixed(2)} ${p[i + 1]!.toFixed(2)}`;
  return `M${at(0)}C${at(2)} ${at(4)} ${at(6)}C${at(8)} ${at(10)} ${at(12)}L${at(14)}C${at(16)} ${at(18)} ${at(20)}C${at(22)} ${at(24)} ${at(26)}Z`;
}
/** For `clip-path: path('…')`, an SVG, a canvas (`new Path2D(…)`). */
export const pinPath = (w: number, h: number = w * PIN, x = 0, y = 0): string => pathOf(pinPts({ x, y, w, h }));
/** `part` 0 = a pin, 1 = a rectangle with this corner. */
export const windowPath = (box: Box, part: number, corner = 0): string =>
  pathOf(part <= 0 ? pinPts(box) : part >= 1 ? boxPts(box, corner) : mixPts(pinPts(box), boxPts(box, corner), part));

export interface PinShapeProps {
  /** Width in px. */
  size?: number;
  /** Height in widths. */
  tall?: number;
  /** A pin of the same shape is cut out of the middle: a frame this thick, in widths. */
  frame?: number;
  /** It is so thick, px: the same shape in the shade of its colour lies under it. Drawn, never a `drop-shadow` filter. */
  rim?: number;
  className?: string;
  style?: CSSProperties;
}
/** The bare shape in the colour of the text around it. */
export function PinShape({ size = 24, tall = PIN, frame, rim, className, style }: PinShapeProps) {
  const h = 100 * tall;
  const inner = frame && 100 * (1 - 2 * frame);
  return (
    <svg className={className} style={{ display: 'block', flex: 'none', ...(rim && { overflow: 'visible' }), ...style }} width={size} height={size * tall} viewBox={`0 0 100 ${h}`} fill="currentColor" fillRule="evenodd" aria-hidden="true">
      {rim ? <path d={pinPath(100, h)} transform={`translate(0 ${(rim * 100) / size})`} fill="var(--shade)" /> : null}
      <path d={pinPath(100, h) + (inner ? pinPath(inner, h - 100 * frame * 2.35, 100 * frame, 100 * frame) : '')} />
    </svg>
  );
}
