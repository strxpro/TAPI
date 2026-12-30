/**
 * Handfuls of places, one on the screen at a time. The next one peeks out at the bottom as strips in its own
 * colours; pulled up, it grows out of them and squeezes the present one flat. The volume of the screen is
 * constant, so nothing scrolls. Between rests everything is `transform` and `clip-path`.
 */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Block, Line, Stack, type BlockHandle, type Tone } from '../../kit';
import { feel } from '../../feel/feel';
import { calm, clamp, lerp, onDraw, rubber, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { GAP } from '../../theme/tokens';

export interface Handful {
  key: string;
  /** Rows of colours, as the blocks lie in it: what peeks out before it is pulled up. */
  strips: readonly (readonly Tone[])[];
  render(active: boolean): ReactNode;
}
export interface HandfulsHandle {
  go(index: number): void;
}
interface Props {
  handfuls: readonly Handful[];
  /** Read by a screen reader on the strips. */
  next: string;
  onIndex?(index: number): void;
  disabled?: boolean;
  ref?: Ref<HandfulsHandle | null>;
}

const STRIP = 28;
/** From this share of the way a letting finger goes on, a quick one earlier. */
const FAR = 0.26;
const THROW_S = 0.16;

interface Layer {
  box: HTMLDivElement | null;
  spacer: BlockHandle | null;
}

export function Handfuls({ handfuls, next, onIndex, disabled = false, ref }: Props) {
  const room = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const [at] = useState(() => new Spring(0, SPRINGS.tab));
  const layers = useRef(new Map<string, Layer>());
  const strips = useRef(new Map<string, HTMLDivElement | null>());
  const last = Math.max(0, handfuls.length - 1);

  useLayoutEffect(() => {
    const el = room.current;
    if (!el) return;
    setHeight(el.clientHeight);
    const observer = new ResizeObserver(() => setHeight(el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const full = (i: number) => height - (i < last ? STRIP + GAP : 0);

  const draw = useRef(() => {});
  draw.current = () => {
    if (!height) return;
    const p = clamp(at.p, 0, last);
    const over = at.p - p;
    const k = Math.min(Math.floor(p), Math.max(0, last - 1));
    const f = last ? p - k : 0;
    // The peek of the one after next grows while the next one arrives.
    const foot = k + 1 < last ? (STRIP + GAP) * f : 0;
    const below = last ? lerp(STRIP, full(k + 1), f) : 0;
    const above = last ? height - foot - below - GAP * (1 - f) : height;
    const give = rubber(Math.abs(over) * height, 60);
    handfuls.forEach((handful, i) => {
      const layer = layers.current.get(handful.key);
      if (!layer?.box) return;
      const mine = full(i);
      let size = i === k ? above : i === k + 1 ? below : 0;
      let y = i === k ? 0 : above + GAP * (1 - f);
      if (over < 0 && i === 0) { y = give; size -= give; }
      if (over > 0 && i === last) size -= give;
      const shown = size > 5 && !(i === k + 1 && f < 0.001) && !(i === k && last > 0 && f > 0.999);
      const style = layer.box.style;
      style.visibility = shown ? '' : 'hidden';
      style.zIndex = i === k + 1 ? '1' : '0';
      if (!shown) return;
      style.transform = y ? `translateY(${y.toFixed(2)}px)` : '';
      style.opacity = i === k + 1 && f < 0.12 ? (f / 0.12).toFixed(3) : '';
      // The spacer under the blocks takes what they must give away; at rest it is one invisible pixel.
      layer.spacer?.scale(size > mine - 0.6 ? 1 : (mine - 1) * (mine / size - 1));
    });
    handfuls.forEach((handful, i) => {
      const strip = strips.current.get(handful.key);
      if (!strip) return;
      const seen = clamp(1 - Math.abs(at.p - (i - 1)) * 5, 0, 1);
      strip.style.opacity = seen.toFixed(3);
      strip.style.visibility = seen ? '' : 'hidden';
      strip.style.pointerEvents = seen > 0.9 ? '' : 'none';
    });
  };
  useEffect(() => onDraw(() => draw.current()), []);
  useLayoutEffect(() => {
    if (at.t > last) at.set(last);
    draw.current();
    wake();
  });
  const shown = Math.min(index, last);

  const go = (to: number, velocity?: number) => {
    const target = clamp(to, 0, last);
    if (target !== shown) {
      feel('klocek');
      setIndex(target);
      onIndex?.(target);
    } else if (velocity !== undefined && Math.abs(at.p - target) > 0.02) feel('dotyk');
    at.tune(SPRINGS.tab).to(target, velocity);
  };
  useImperativeHandle(ref, () => ({ go }));

  const held = useRef({ from: 0, far: false });
  const drag = useDrag({
    axis: 'y',
    disabled: disabled || !height,
    onStart: () => {
      held.current = { from: at.p, far: false };
    },
    onMove({ dy }) {
      at.set(held.current.from - dy / height);
      const far = Math.abs(at.p - shown) > FAR;
      if (far !== held.current.far) {
        held.current.far = far;
        feel(at.p < 0 || at.p > last ? 'opor' : 'przeskok');
      }
    },
    onEnd({ vy, cancelled }) {
      const v = cancelled ? 0 : -vy / height;
      const goal = at.p + v * THROW_S - shown;
      go(cancelled ? shown : shown + (goal > FAR ? 1 : goal < -FAR ? -1 : 0), calm() ? undefined : clamp(v, -6, 6));
    },
  });

  return (
    <div ref={room} className="c-room" {...drag}>
      {height > 0 && handfuls.map((handful, i) => {
        if (Math.abs(i - shown) > 1) return null;
        const layer = layers.current.get(handful.key) ?? { box: null, spacer: null };
        layers.current.set(handful.key, layer);
        return (
          <div
            key={handful.key}
            ref={(el) => void (layer.box = el)}
            className="c-layer"
            style={{ height: full(i) }}
            data-handful={i}
            {...(i !== shown && { inert: true, 'data-still': '' })}
          >
            <Stack gap={0} height={full(i)}>
              <Stack>{handful.render(i === shown)}</Stack>
              <Block ref={(handle) => void (layer.spacer = handle)} grow={0} height={1} pad={0} radius={0} className="c-spacer" />
            </Stack>
          </div>
        );
      })}
      {height > 0 && handfuls.map((handful, i) =>
        i > 0 && Math.abs(i - 1 - shown) <= 1 ? (
          <div key={`s-${handful.key}`} ref={(el) => void strips.current.set(handful.key, el)} className="c-strips" {...(i - 1 !== shown && { inert: true, 'data-still': '' })}>
            <button type="button" aria-label={next} data-press="" onClick={() => go(i)} />
            {handful.strips.map((row, n) => (
              <Line key={n} height={(STRIP - GAP * (handful.strips.length - 1)) / handful.strips.length}>
                {row.map((tone, j) => <Block key={`${j}-${tone}`} tone={tone} pad={0} radius={6} />)}
              </Line>
            ))}
          </div>
        ) : null,
      )}
    </div>
  );
}
