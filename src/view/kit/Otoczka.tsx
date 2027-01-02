/**
 * The ring around a place (or a person) that has a story: as many pieces as there are stories, the new ones in strong candy
 * colours, the seen ones pale. A small ball runs around it once, when it is first seen, and lights the pieces on its way; with `go`
 * it lands on the shoulder and becomes the button „▶ 3”.
 * It draws nothing but itself: put it beside the picture, in the same element with `position: relative`.
 */
import { useEffect, useMemo, useRef } from 'react';
import { move } from '../motion/lift';
import { lighter } from '../motion/lzej';
import { calm, clamp, onTick, smooth } from '../motion/spring';
import { whenCalm } from '../shell/calm';
import { barwa, hueFor, type Barwa } from '../theme';
import { feel } from '../feel/feel';
import { candyOf, MOST, outline, wayOf } from './otoczka-path';
import { boxPts, PIN, pinPts } from './okno/shape';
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

const SUN = 92;
const RUN_MS = 1_250;
const ran = new Set<string>();

export const thickness = (size: number): { line: number; gap: number } => (size > 180 ? { line: 7, gap: 6 } : size > 70 ? { line: 4.5, gap: 4 } : size > 44 ? { line: 3.5, gap: 3 } : { line: 3, gap: 2.5 });

export function Otoczka({ size, shape = 'pin', tall = shape === 'pin' ? PIN : 1, parts, fresh, hue, line = thickness(size).line, gap = thickness(size).gap, runs, late = 0, go }: OtoczkaProps) {
  const root = useRef<HTMLSpanElement>(null);
  const ball = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Only what is seen grows with the ball: the place for the finger is there from the first moment. */
  const sign = useRef<HTMLSpanElement>(null);
  const high = size * tall;
  const way = useMemo(() => {
    const out = gap + line / 2;
    const box = { x: -out, y: -out, w: size + 2 * out, h: high + out * (shape === 'pin' ? 2.35 : 2) };
    return wayOf(outline(shape === 'pin' ? pinPts(box) : boxPts(box, shape === 'kolo' ? box.w / 2 : size * 0.28 + out)));
  }, [size, high, shape, line, gap]);
  const count = Math.min(MOST, Math.max(0, parts));
  const news = Math.min(count, Math.ceil((fresh / Math.max(1, parts)) * count));
  const candy = candyOf(hue === undefined ? null : hueFor(hue), runs);
  const key = runs && news > 0 ? runs : null;

  useEffect(() => {
    const el = root.current;
    if (!el || !key || ran.has(key) || calm() || lighter()) return;
    let off = (): void => undefined;
    let here = true;
    const pieces = [...el.querySelectorAll<SVGPathElement>('[data-piece]')];
    const draw = (part: number) => {
      const [x, y] = way.at(part);
      if (ball.current) {
        const grown = smooth(part, 0, 0.04) * (go ? 1 : 1 - smooth(part, 0.95, 1));
        move(ball.current, `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${grown.toFixed(3)})`);
      }
      pieces.forEach((piece, i) => { piece.style.opacity = smooth(part, i / pieces.length, (i + 0.5) / pieces.length).toFixed(3); });
      if (sign.current) sign.current.style.scale = smooth(part, 0.9, 1).toFixed(3);
    };
    const rest = () => {
      if (ball.current) ball.current.style.transform = '';
      if (sign.current) sign.current.style.scale = '';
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
            <path key={i} data-piece="" data-seen={seen || undefined} {...barwa(candy[i % candy.length]!)} d={way.d} strokeWidth={line}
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
          <span ref={sign}><svg width="11" height="13" viewBox="0 0 11 13" aria-hidden="true"><path d="M1.6 1.8v9.4L9.4 6.5z" /></svg>{parts}</span>
        </button>
      ) : null}
    </span>
  );
}
