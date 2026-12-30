import { useContext, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type Ref } from 'react';
import { feel, feelCount } from '../feel/feel';
import { Edges, outline, type Radii } from '../motion/body';
import { pressKeys, useFinger } from '../motion/gestures';
import { PackNode } from '../motion/pack';
import { calm, clamp, smooth, SPRINGS, wake, type Feel, type SpringName } from '../motion/spring';
import type { Point, Rect } from '../shell/router';
import type { Tone } from '../theme/tokens';
import { FillContext, PackContext, PASSING_MS, ScrollContext } from './context';

/**
 * soft    a slab with round corners
 * round   a circle, or a capsule when the room is not square
 * arch    straight at the top, round at the bottom, like a cup
 * pill    half as high as round, for small things in a line
 */
export type Shape = 'soft' | 'round' | 'arch' | 'pill';

export interface Press {
  /** Where it was touched; the middle of the block for a keyboard. The flood between worlds starts here. */
  point: Point;
  rect: Rect;
  /** Ready for `router.push(name, params, press)` when the block has a `morph` id. */
  morph?: { id: string; rect: Rect };
}

/** For motion that the screen starts itself. */
export interface BlockHandle {
  el: HTMLElement;
  /** Bends the edges: a hit, px/s outwards. 60 is a tap, 160 a landing. */
  hit(top: number, right?: number, bottom?: number, left?: number): void;
  /** Takes room from the neighbours, 1 = at rest. Without a spring it follows a finger or a clock. */
  scale(factor: number, feel?: Feel): void;
  rect(): Rect;
}

export interface BlockProps {
  children?: ReactNode;
  tone?: Tone;
  shape?: Shape;
  /** Share of the room in its stack, default 1. `0` = as much as the content needs. */
  grow?: number;
  /** Height in px, on a scrolling screen. */
  height?: number;
  /** Corner in px, or four of them from the top left clockwise. Default from the shape and the size. */
  radius?: number | readonly [number, number, number, number];
  /** Distance of the content from the edge, px. Default 20; `0` for a picture. */
  pad?: number | string;
  onPress?(press: Press): void;
  /** Id of the element shared with the next screen, e.g. `venue-${id}`. */
  morph?: string;
  /** What a screen reader says. Needed when the letters alone do not explain what happens. */
  label?: string;
  disabled?: boolean;
  /** This one is chosen (tabs, filters). */
  pressed?: boolean;
  role?: string;
  /** For `role="radio"`, `"switch"`, `"checkbox"`. */
  checked?: boolean;
  /** How it goes to a new size when the layout changes. */
  tempo?: SpringName;
  /** Size in the first frame of a new screen (1 = at rest): one block that comes apart into a few. */
  born?: number;
  /** `data-…` attributes. */
  data?: Readonly<Record<`data-${string}`, string>>;
  ref?: Ref<BlockHandle | null>;
  className?: string;
  style?: CSSProperties;
}

const rectOf = (el: Element): Rect => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return { x, y, width, height };
};

function radiiOf(shape: Shape, radius: BlockProps['radius'], w: number, h: number): Radii {
  if (typeof radius === 'number') return [radius, radius, radius, radius];
  if (radius) return radius;
  if (shape === 'round' || shape === 'pill') return ['round', 'round', 'round', 'round'];
  if (shape === 'arch') return [40, 40, w / 2, w / 2];
  const r = Math.min(w, h) > 220 ? 44 : Math.min(w, h) > 90 ? 40 : 28;
  return [r, r, r, r];
}
const css = (radii: Radii) => radii.map((r) => (r === 'round' ? '9999px' : `${r}px`)).join(' ');

/** The one thing screens are made of. */
export function Block(props: BlockProps) {
  const { children, tone = 'block', shape = 'soft', grow = 1, height, radius, pad, onPress, morph, label, disabled = false, pressed, role, checked, tempo, born, data, ref, className, style } = props;
  const el = useRef<HTMLDivElement>(null);
  const skin = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const up = useContext(PackContext);
  const inScroll = useContext(ScrollContext);
  const [node] = useState(() => new PackNode('y'));
  const [edges] = useState(() => new Edges());
  const look = useRef({ shape, radius });
  look.current = { shape, radius };
  node.tempo = SPRINGS[tempo ?? 'pack'];
  node.born = born ?? 1;
  /** A block outside any stack is a pack of one. */
  const alone = up === null;

  useLayoutEffect(() => {
    if (!el.current) return;
    let moving = false;
    let corners = '';
    node.busy = () => !edges.still;
    node.draw = (now, rest) => {
      const s = skin.current?.style;
      const f = face.current?.style;
      if (!s || !f) return;
      const radii = radiiOf(look.current.shape, look.current.radius, rest.w, rest.h);
      if (!now) {
        if (moving) {
          moving = false;
          skin.current?.removeAttribute('data-moving');
          s.clipPath = s.visibility = f.transform = f.opacity = '';
        }
        const next = css(radii);
        if (next !== corners) s.borderRadius = corners = next;
        return;
      }
      if (!moving) {
        moving = true;
        skin.current?.setAttribute('data-moving', '');
      }
      if (now.w < 4.5 || now.h < 4.5) {
        s.visibility = 'hidden';
        return;
      }
      s.visibility = '';
      const x = now.x - rest.x;
      const y = now.y - rest.y;
      const sx = rest.w ? now.w / rest.w : 1;
      const sy = rest.h ? now.h / rest.h : 1;
      s.clipPath = `path("${outline({ x, y, w: now.w, h: now.h }, radii, edges.bend)}")`;
      f.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
      const seen = smooth(Math.min(sx, sy), 0.16, 0.34);
      f.opacity = seen === 1 ? '' : seen.toFixed(3);
    };
    return node.attach(el.current, up);
  }, [node, edges, up]);
  // A new shape or corner is drawn with the next measurement.
  useLayoutEffect(() => node.stir(), [node, shape, radius]);

  const handle = useRef<BlockHandle | null>(null);
  useImperativeHandle(ref, () => {
    handle.current ??= {
      get el() {
        return el.current as HTMLElement;
      },
      hit(...speeds) {
        edges.hit(...speeds);
        node.stir();
      },
      scale(factor, spring) {
        if (spring) node.scale(factor, spring);
        else node.hold(factor);
      },
      rect: () => rectOf(el.current as HTMLElement),
    };
    return handle.current;
  }, [node, edges]);

  const active = Boolean(onPress) && !disabled;
  const late = useRef(false);
  const finger = useFinger({
    disabled: !active,
    wait: inScroll ? PASSING_MS : 0,
    onDown({ x, y, tapped }) {
      // A tap that is already over is answered by what it does, below; twice would be a rattle.
      late.current = tapped;
      if (!tapped) feel('ugiecie');
      if (calm()) return el.current?.setAttribute('data-down', '');
      // It leans towards the finger: the nearest edge gives the most.
      const { w, h } = node.rest;
      const at = el.current?.getBoundingClientRect();
      const [rx, ry] = at && w && h ? [clamp(((x - at.x) / at.width) * 2 - 1, -1, 1), clamp(((y - at.y) / at.height) * 2 - 1, -1, 1)] : [0, 0];
      const [all, more] = alone ? [-70, -60] : [40, 60];
      edges.hit(all - more * ry, all + more * rx, all + more * ry, all - more * rx);
      if (!alone) node.press(true);
      node.stir();
    },
    onUp() {
      el.current?.removeAttribute('data-down');
      if (!alone) node.scale(1, SPRINGS.release);
      wake();
    },
  });
  const press = (event: MouseEvent) => {
    if (!onPress || !el.current) return;
    if (disabled) return feel('opor');
    const rect = rectOf(el.current);
    const byKeys = event.detail === 0 && !event.clientX && !event.clientY;
    const point = byKeys ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : { x: event.clientX, y: event.clientY };
    const before = feelCount();
    onPress({ point, rect, ...(morph && { morph: { id: morph, rect } }) });
    if (late.current && feelCount() === before) feel('ugiecie');
    late.current = false;
  };

  return (
    <div
      ref={el}
      className={`k-block ${className ?? ''}`}
      data-tone={tone}
      data-shape={shape}
      data-hug={grow === 0 || undefined}
      {...(morph && { 'data-morph': morph })}
      style={{ '--grow': grow, ...(height !== undefined && { flex: 'none', height }), ...style } as CSSProperties}
      {...(onPress
        ? {
            role: role ?? 'button',
            tabIndex: disabled ? -1 : 0,
            'data-press': '',
            'aria-disabled': disabled || undefined,
            'aria-pressed': role ? undefined : pressed,
            'aria-checked': checked,
            onClick: press,
            onKeyDown: pressKeys,
            ...finger,
          }
        : { role })}
      {...data}
      aria-label={label}
    >
      <div ref={skin} className="k-skin">
        <div ref={face} className="k-face" style={pad === undefined ? undefined : { padding: pad }}>
          <PackContext value={null}>
            <FillContext value={true}>{children}</FillContext>
          </PackContext>
        </div>
      </div>
    </div>
  );
}
