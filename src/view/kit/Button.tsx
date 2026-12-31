import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { calm } from '../motion/spring';
import { barwa, type Tone } from '../theme/tokens';
import type { Act, ActState } from './act';
import type { Press } from './Block';
import { copy } from './copy';
import { Icon, type IconName } from './icons';
import { PIN, pinPath } from './okno/shape';
import { pressOf } from './press';

/** The state of a button is a colour of its own: green for done, a pale red for "try again". */
const DONE_HUE = 156;
const WRONG_HUE = 37;
const hueOf = (state: ActState) => (state === 'done' ? barwa(DONE_HUE) : state === 'fail' || state === 'off' ? barwa(WRONG_HUE) : null);

/** The pin that fills with light from its point up. */
export const BusyPin = ({ size = 20 }: { size?: number }) => (
  <svg className="k-busypin" width={size} height={size * PIN} viewBox={`0 0 22 ${22 * PIN}`} aria-hidden="true">
    <path d={pinPath(22)} />
    <path d={pinPath(22)} />
  </svg>
);
const Face = ({ state, icon, size }: { state: ActState; icon?: IconName | undefined; size: number }) =>
  state === 'busy' ? <BusyPin size={size} /> : state === 'done' ? <Icon name="check" size={size + 1} weight={2.8} /> : state === 'idle' ? (icon ? <Icon name={icon} size={size + 1} weight={2.1} /> : null) : <Icon name="undo" size={size + 1} weight={2.4} />;

/** Says no with the whole button, once. */
export function shake(el: Element | null): void {
  if (!el || calm()) return;
  el.animate([0, -7, 6, -4, 2, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 320, easing: 'ease-out' });
}
function useShakeOn(state: ActState, el: { current: HTMLElement | null }): void {
  useEffect(() => {
    if (state === 'fail' || state === 'off') shake(el.current);
  }, [state, el]);
}

export interface ButtonProps {
  /** One verb. */
  children: string;
  /** May be left out when `act` is given: then the touch runs it. */
  onPress?(press: Press): void;
  /** From `useAct`: the button shows busy, done, failed and no network by itself. */
  act?: Act;
  /** `main` (ink, one per screen, the default) · `full` (the colour of the place, one more at most) · `soft` (a quiet field) · `line` (only an edge, on a coloured ground). `ink` = `main`, `quiet` = `soft`. */
  look?: 'main' | 'full' | 'ink' | 'quiet' | 'soft' | 'line';
  icon?: IconName;
  /** An arrow at the end: it leads somewhere. */
  arrow?: boolean;
  /** Something is on its way: a pin fills and no more taps are taken. With `act` it is not needed. */
  busy?: boolean;
  /** Says what is missing in its own word: "Wybierz ocenę". Still answers the finger, with a no. */
  disabled?: boolean;
  /** 58 px by default, `small` 46 px. */
  size?: 'big' | 'small';
  /** Side by side: share of the width. */
  grow?: number;
  label?: string;
  morph?: string;
  /** A colour of its own, only for a door to another world or a place. */
  tone?: Tone;
  className?: string;
}

const LOOK_OF: Partial<Record<Tone, NonNullable<ButtonProps['look']>>> = { yes: 'main', action: 'main', active: 'main', flip: 'main', card: 'soft', block: 'soft', no: 'soft', tint: 'soft', deep: 'soft', number: 'soft', open: 'soft', nav: 'soft' };
const SAME: Partial<Record<NonNullable<ButtonProps['look']>, NonNullable<ButtonProps['look']>>> = { ink: 'main', quiet: 'soft' };

/** One thing to do, one verb. */
export function Button({ children, onPress, act, look, icon, arrow, busy = false, disabled = false, size = 'big', grow, label, morph, tone, className }: ButtonProps) {
  const el = useRef<HTMLButtonElement>(null);
  const asked = look ?? (tone ? LOOK_OF[tone] : 'main');
  const as = asked && (SAME[asked] ?? asked);
  const state: ActState = act && act.state !== 'idle' ? act.state : busy ? 'busy' : 'idle';
  const taken = state === 'busy' || state === 'done';
  useShakeOn(state, el);
  return (
    <button
      ref={el}
      type="button"
      className={`k-button ${className ?? ''}`}
      data-look={as}
      data-size={size}
      data-press=""
      data-s={state === 'idle' ? undefined : state}
      data-busy={state === 'busy' || undefined}
      data-hug={grow === 0 || undefined}
      {...(!as && { 'data-tone': tone })}
      {...(morph && { 'data-morph': morph })}
      {...hueOf(state)}
      aria-disabled={disabled || taken || undefined}
      aria-busy={state === 'busy' || undefined}
      aria-label={state === 'idle' ? label : undefined}
      style={{ '--grow': grow ?? 1 } as CSSProperties}
      onClick={(event) => {
        if (!el.current || taken) return;
        if (disabled) return feel('odmowa');
        if (!onPress) return void act?.run();
        if (!act) feel('dotyk');
        onPress(pressOf(event, el.current, morph));
      }}
    >
      <Face state={state} icon={icon} size={20} />
      <span key={state} className={state === 'idle' ? undefined : 'k-said'} {...(act && { 'aria-live': 'polite' as const })}>{act?.words ?? children}</span>
      {arrow && state === 'idle' ? <Icon name="arrow" size={19} weight={2.3} /> : null}
    </button>
  );
}

export interface IconButtonProps {
  icon: IconName;
  /** What it does, for a screen reader. */
  label: string;
  onPress(press: Press): void;
  /** `paper`: white (default) · `soft`: a quiet field on white · `ink`: the way back or out of a white screen · `acc`: the colour of the place · `glass`: on a photograph · `bare` */
  look?: 'paper' | 'soft' | 'ink' | 'acc' | 'glass' | 'bare';
  /** px, 48 by default. A smaller one still answers 44 px under the finger. */
  size?: number;
  /** A saved bookmark: filled, on ink, and it pops when it becomes so. */
  on?: boolean;
  /** A small number in the corner. */
  badge?: number;
  /** The pin fills in the place of the icon. */
  busy?: boolean;
  disabled?: boolean;
  className?: string;
}

/** A circle with an icon. */
export function IconButton({ icon, label, onPress, look = 'paper', size = 48, on, badge, busy = false, disabled, className }: IconButtonProps) {
  const small = Math.round(Math.min(24, size * 0.48));
  return (
    <button
      type="button"
      className={`k-iconbutton ${className ?? ''}`}
      data-look={look}
      data-on={on || undefined}
      data-press=""
      aria-label={label}
      aria-pressed={on}
      aria-busy={busy || undefined}
      disabled={disabled}
      style={{ width: size, height: size }}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        if (busy) return;
        feel(on === false ? 'wybor' : 'dotyk');
        onPress(pressOf(event, event.currentTarget));
      }}
    >
      {busy ? <BusyPin size={small - 2} /> : <Icon key={String(on)} name={icon} size={small} weight={2.1} filled={on ?? false} {...(on && { className: 'k-pop' })} />}
      {badge ? <b className="k-badge" key={badge}>{badge}</b> : null}
    </button>
  );
}

export interface IconWordProps {
  icon: IconName;
  /** One word; another one when it is on: "Zapisz", "Zapisane". */
  children: string;
  onPress?(press: Press): void;
  act?: Act;
  on?: boolean;
  disabled?: boolean;
  label?: string;
}

/** An icon over a word. Three to five of them share a `<Line gap={6}>`. */
export function IconWord({ icon, children, onPress, act, on, disabled = false, label }: IconWordProps) {
  const el = useRef<HTMLButtonElement>(null);
  const state = act?.state ?? 'idle';
  useShakeOn(state, el);
  return (
    <button
      ref={el}
      type="button"
      className="k-iconword"
      data-press=""
      data-on={on || undefined}
      data-s={state === 'idle' ? undefined : state}
      {...hueOf(state)}
      aria-pressed={on}
      aria-disabled={disabled || state === 'busy' || undefined}
      aria-busy={state === 'busy' || undefined}
      aria-label={state === 'idle' ? label : undefined}
      onClick={(event) => {
        if (!el.current || state === 'busy' || state === 'done') return;
        if (disabled) return feel('odmowa');
        if (!onPress) return void act?.run();
        if (!act) feel(on === false ? 'wybor' : 'dotyk');
        onPress(pressOf(event, el.current));
      }}
    >
      {state === 'idle' ? <Icon key={String(on)} name={icon} size={24} weight={2.1} filled={on ?? false} {...(on && { className: 'k-pop' })} /> : <Face state={state} size={22} />}
      <span {...(act && { 'aria-live': 'polite' as const })}>{act?.words ?? children}</span>
    </button>
  );
}

/** Closes what has been opened. */
export function CloseButton({ onPress, label, look = 'soft' }: { onPress(): void; label?: string; look?: IconButtonProps['look'] }) {
  const t = useT(copy);
  return <IconButton icon="close" look={look} label={label ?? t('close')} onPress={onPress} className="k-x" />;
}

/** A word that does something: in the header, at the end of a sentence. 44 px high under the finger. */
export function TextButton({ children, onPress, label, disabled }: { children: ReactNode; onPress(): void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="k-textbutton"
      data-press=""
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        feel('dotyk');
        onPress();
      }}
    >
      {children}
    </button>
  );
}
