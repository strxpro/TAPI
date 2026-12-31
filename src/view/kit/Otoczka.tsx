/**
 * The ring around a place (or a person) that has a story: as many pieces as there are stories, the new ones in strong candy
 * colours, the seen ones pale. A small ball runs around it once, when it is first seen, and lights the pieces on its way; with `go`
 * it lands on the shoulder and becomes the button „▶ 3”.
 * It draws nothing but itself: put it beside the picture, in the same element with `position: relative`.
 */
import { useEffect, useMemo, useRef } from 'react';
import { calm, clamp, onTick, smooth } from '../motion/spring';
import { whenCalm } from '../shell/calm';
import { barwa, hueFor, type Barwa } from '../theme';
import { feel } from '../feel/feel';
import { boxPts, PIN, pinPts, type Points } from './okno/shape';
import { pressOf, type Press } from './press';
import './otoczka.css';

export interface OtoczkaProps {
  /** Width in px of what it goes around. The ring lies outside of it, `reach` px wide. */
  size: number;
  /** Height in widths, like that of `Okno`. */
  tall?: number;
  /** A pin (a photograph of a place), a sign (its logo) or a circle (a person). */
  shape?: 'pin' | 'znak' | 'kolo';
  /** How many stories there are, and how many of them are new. */
  parts: number;
  fresh: number;
  /** What the ground around is painted with: a piece never takes nearly the same colour. */
  hue?: Barwa;
  /** Thickness in px and the air between it and the picture. By themselves from the size. */
  line?: number;
  gap?: number;
  /** The ball runs once a visit for every such name. Without it there is no ball. */
  runs?: string;
  /** It waits so long after it was seen, ms: in a row one ball goes after another. */
  late?: number;
  /** The button on the shoulder. */
  go?: { label: string; onPress(press: Press): void };
}

/** Yellow, pink, sky, lime, violet, orange. */
const CANDY = [92, 350, 230, 125, 296, 40] as const;
const SUN = 92;
/** Closer than this on the wheel two colours are one for the eye. */
const NEAR = 38;
/** More pieces than this are a dotted line. */
const MOST = 8;
const RUN_MS = 1_250;
const ran = new Set<string>();

type Curve = readonly [number, number, number, number, number, number, number, number];
const flat = (p: Points, a: number, b: number): Curve => [p[a]!, p[a + 1]!, p[a]!, p[a + 1]!, p[b]!, p[b + 1]!, p[b]!, p[b + 1]!];
const bow = (p: Points, a: number): Curve => p.slice(a, a + 8) as unknown as Curve;
/** The outline begins on the right shoulder, where the button stands, and goes clockwise. */
function outline(p: Points): Curve[] {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = bow(p, 6);
  const mid = (a: number, b: number) => (a + b) / 2;
  const [ax, ay, bx, by, cx, cy] = [mid(x0, x1), mid(y0, y1), mid(x1, x2), mid(y1, y2), mid(x2, x3), mid(y2, y3)];
  const [dx, dy, ex, ey] = [mid(ax, bx), mid(ay, by), mid(bx, cx), mid(by, cy)];
  const [sx, sy] = [mid(dx, ex), mid(dy, ey)];
  return [[sx, sy, ex, ey, cx, cy, x3, y3], flat(p, 12, 14), bow(p, 14), bow(p, 20), flat(p, 26, 0), bow(p, 0), [x0, y0, ax, ay, dx, dy, sx, sy]];
}
const STEPS = 14;
interface Way { d: string; long: number; at(part: number): readonly [number, number] }
function wayOf(curves: readonly Curve[]): Way {
  const dots: (readonly [x: number, y: number, far: number])[] = [];
  let far = 0;
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of curves)
    for (let i = dots.length ? 1 : 0; i <= STEPS; i++) {
      const [t, u] = [i / STEPS, 1 - i / STEPS];
      const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
      const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
      const last = dots.at(-1);
      if (last) far += Math.hypot(x - last[0], y - last[1]);
      dots.push([x, y, far]);
    }
  const n = (v: number) => v.toFixed(2);
  return {
    d: `M${n(curves[0]![0])} ${n(curves[0]![1])}${curves.map(([, , ...rest]) => `C${rest.map(n).join(' ')}`).join('')}Z`,
    long: far,
    at(part) {
      const goal = clamp(part, 0, 1) * far;
      const next = Math.max(1, dots.findIndex((dot) => dot[2] >= goal));
      const [a, b] = [dots[next - 1]!, dots[next]!];
      const k = (goal - a[2]) / Math.max(0.001, b[2] - a[2]);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    },
  };
}
const candyFor = (ground: number | null): readonly number[] => {
  if (ground === null) return CANDY;
  const free = CANDY.filter((one) => Math.abs(((one - ground + 540) % 360) - 180) > NEAR);
  return free.length ? free : CANDY;
};
export const thickness = (size: number): { line: number; gap: number } => (size > 180 ? { line: 7, gap: 6 } : size > 70 ? { line: 4.5, gap: 4 } : size > 44 ? { line: 3.5, gap: 3 } : { line: 3, gap: 2.5 });

export function Otoczka({ size, shape = 'pin', tall = shape === 'pin' ? PIN : 1, parts, fresh, hue, line = thickness(size).line, gap = thickness(size).gap, runs, late = 0, go }: OtoczkaProps) {
  const root = useRef<HTMLSpanElement>(null);
  const ball = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const high = size * tall;
  const way = useMemo(() => {
    const out = gap + line / 2;
    const box = { x: -out, y: -out, w: size + 2 * out, h: high + out * (shape === 'pin' ? 2.35 : 2) };
    return wayOf(outline(shape === 'pin' ? pinPts(box) : boxPts(box, shape === 'kolo' ? box.w / 2 : size * 0.28 + out)));
  }, [size, high, shape, line, gap]);
  const count = Math.min(MOST, Math.max(0, parts));
  const news = Math.min(count, Math.ceil((fresh / Math.max(1, parts)) * count));
  const candy = candyFor(hue === undefined ? null : hueFor(hue));
  // Neighbours with one story each are not all of one colour.
  const first = [...(runs ?? '')].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  const key = runs && news > 0 ? runs : null;

  useEffect(() => {
    const el = root.current;
    if (!el || !key || ran.has(key) || calm()) return;
    let off = (): void => undefined;
    let here = true;
    const pieces = [...el.querySelectorAll<SVGPathElement>('[data-piece]')];
    const draw = (part: number) => {
      const [x, y] = way.at(part);
      if (ball.current) {
        const grown = smooth(part, 0, 0.04) * (go ? 1 : 1 - smooth(part, 0.95, 1));
        ball.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${grown.toFixed(3)})`;
      }
      pieces.forEach((piece, i) => { piece.style.opacity = smooth(part, i / pieces.length, (i + 0.5) / pieces.length).toFixed(3); });
      if (button.current) button.current.style.transform = `scale(${smooth(part, 0.9, 1).toFixed(3)})`;
    };
    const rest = () => {
      for (const node of [ball.current, button.current]) if (node) node.style.transform = '';
      pieces.forEach((piece) => { piece.style.opacity = ''; });
    };
    // Only for somebody who is looking, and never under the welcome.
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      watch.disconnect();
      void whenCalm().then(() => {
        if (!here || ran.has(key)) return;
        ran.add(key);
        let spent = -late;
        draw(0);
        off = onTick((dt) => {
          spent += dt * 1000;
          const part = Math.max(0, spent / RUN_MS);
          if (part >= 1) {
            rest();
            if (button.current) button.current.dataset.lands = '';
            return false;
          }
          draw(smooth(part, 0, 1));
          return true;
        });
      });
    }, { threshold: 0.6 });
    watch.observe(el);
    return () => {
      here = false;
      watch.disconnect();
      off();
      rest();
    };
  }, [key, way, Boolean(go), count, late]);

  if (!count) return null;
  const share = way.long / count;
  const hole = count > 1 ? line * 1.9 : 0;
  const [sx, sy] = way.at(0);
  return (
    <span ref={root} className="otoczka" style={{ width: size, height: high }} aria-hidden={go ? undefined : true}>
      <svg width={size} height={high} aria-hidden="true">
        <path className="otoczka-rim" d={way.d} strokeWidth={line * 1.8} />
        {Array.from({ length: count }, (_, i) => {
          const seen = i < count - news;
          return (
            <path key={i} data-piece="" data-seen={seen || undefined} {...barwa(candy[(i + first) % candy.length]!)} d={way.d} strokeWidth={line}
              strokeDasharray={hole ? `${(share - hole).toFixed(2)} ${way.long.toFixed(2)}` : undefined} strokeDashoffset={hole ? (-(i * share + hole / 2)).toFixed(2) : undefined} />
          );
        })}
      </svg>
      {key ? <i ref={ball} className="otoczka-ball" {...barwa(SUN)} style={{ width: line * 3, height: line * 3, margin: line * -1.5 }} /> : null}
      {go ? (
        <button ref={button} type="button" className="otoczka-go" data-seen={news ? undefined : ''} {...barwa(SUN)} style={{ left: sx, top: sy }} aria-label={go.label}
          onClick={(event) => {
            event.stopPropagation();
            feel('rosnie');
            go.onPress(pressOf(event, event.currentTarget));
          }}>
          <span><svg width="11" height="13" viewBox="0 0 11 13" aria-hidden="true"><path d="M1.6 1.8v9.4L9.4 6.5z" /></svg>{parts}</span>
        </button>
      ) : null}
    </span>
  );
}
