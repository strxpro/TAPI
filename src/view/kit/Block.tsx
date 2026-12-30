import { useContext, useImperativeHandle, useRef, type CSSProperties, type MouseEvent, type ReactNode, type Ref } from 'react';
import { feel, feelCount } from '../feel/feel';
import { pressKeys, useFinger } from '../motion/gestures';
import { calm, type Feel, type SpringName } from '../motion/spring';
import type { Rect } from '../shell/router';
import type { Tone } from '../theme/tokens';
import { InsideContext, PASSING_MS, ScrollContext } from './context';
import { pressOf, rectOf, type Press } from './press';

export type { Press } from './press';

/** soft: a card · round: a circle · arch, pill: kept for older screens, drawn as a card and a pill */
export type Shape = 'soft' | 'round' | 'arch' | 'pill';

/** For motion that the screen starts itself. */
export interface BlockHandle {
  el: HTMLElement;
  /** The card nods: something has landed on it. */
  hit(top: number, right?: number, bottom?: number, left?: number): void;
  /** 1 = at rest, 1.5 = as big as it gets (3 % on the screen). */
  scale(factor: number, feel?: Feel): void;
  rect(): Rect;
}

export interface BlockProps {
  children?: ReactNode;
  tone?: Tone;
  shape?: Shape;
  /** Side by side: share of the width. `0` = as much as the content needs. */
  grow?: number;
  /** Height in px of a card that is a picture (`pad={0}`). With content it is as high as the content. */
  height?: number;
  /** Corner in px. By itself: 20, and 14 inside another card. */
  radius?: number | readonly [number, number, number, number];
  /** Distance of the content from the edge, px. Default 16; `0` for a picture. */
  pad?: number | string;
  onPress?(press: Press): void;
  /** Id of the element shared with the next screen, e.g. `venue-${id}`: the card grows into it. */
  morph?: string;
  /** What a screen reader says. Needed when the letters alone do not explain what happens. */
  label?: string;
  disabled?: boolean;
  /** This one is chosen (tabs, filters). */
  pressed?: boolean;
  role?: string;
  /** For `role="radio"`, `"switch"`, `"checkbox"`. */
  checked?: boolean;
  /** `data-…` attributes. */
  data?: Readonly<Record<`data-${string}`, string>>;
  ref?: Ref<BlockHandle | null>;
  className?: string;
  style?: CSSProperties;
  /** Kept for screens that have not been rebuilt yet: a card no longer changes its size when another one is pressed. */
  tempo?: SpringName;
  born?: number;
}

const most = (radius: number, inside: boolean) => Math.min(radius, inside ? 16 : 20);
const cornerOf = (radius: BlockProps['radius'], inside: boolean): string | undefined =>
  radius === undefined ? undefined : typeof radius === 'number' ? `${most(radius, inside)}px` : radius.map((r) => `${most(r, inside)}px`).join(' ');

/** A card: white, a hairline, a soft shadow. Screens are paper with cards on it. */
export function Block(props: BlockProps) {
  const { children, tone = 'card', shape = 'soft', grow = 1, height, radius, pad, onPress, morph, label, disabled = false, pressed, role, checked, data, ref, className, style } = props;
  const el = useRef<HTMLDivElement>(null);
  const skin = useRef<HTMLDivElement>(null);
  const inScroll = useContext(ScrollContext);
  const inside = useContext(InsideContext);
  const handle = useRef<BlockHandle | null>(null);
  useImperativeHandle(ref, () => {
    handle.current ??= {
      get el() {
        return el.current as HTMLElement;
      },
      hit() {
        if (!calm()) skin.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(.975)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
      },
      scale(factor) {
        if (skin.current) skin.current.style.transform = factor === 1 || calm() ? '' : `scale(${(1 + (factor - 1) * 0.06).toFixed(4)})`;
      },
      rect: () => rectOf(el.current as HTMLElement),
    };
    return handle.current;
  }, []);

  const late = useRef(false);
  const finger = useFinger({
    disabled: !onPress || disabled,
    wait: inScroll ? PASSING_MS : 0,
    onDown({ tapped }) {
      // A tap that is already over is answered by what it does, below; twice would be a rattle.
      late.current = tapped;
      if (tapped) return;
      feel('ugiecie');
      el.current?.setAttribute('data-down', '');
    },
    onUp: () => el.current?.removeAttribute('data-down'),
  });
  const press = (event: MouseEvent) => {
    if (!onPress || !el.current) return;
    if (disabled) return feel('opor');
    const before = feelCount();
    onPress(pressOf(event, el.current, morph));
    if (late.current && feelCount() === before) feel('ugiecie');
    late.current = false;
  };
  const picture = pad === 0 || pad === '0';

  return (
    <div
      ref={el}
      className={`k-block ${className ?? ''}`}
      data-tone={tone}
      data-shape={shape}
      data-inside={inside || undefined}
      data-hug={grow === 0 || undefined}
      {...(morph && { 'data-morph': morph })}
      style={{ '--grow': grow, ...(height !== undefined && picture && { flex: 'none', height }), ...style } as CSSProperties}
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
      <div ref={skin} className="k-skin" style={{ borderRadius: cornerOf(radius, inside) }}>
        <div className="k-face" style={pad === undefined ? undefined : { padding: pad }}>
          <InsideContext value={true}>{children}</InsideContext>
        </div>
      </div>
    </div>
  );
}
