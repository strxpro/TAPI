import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import type { Tone } from '../theme/tokens';
import type { Press } from './Block';
import { copy } from './copy';
import { Icon, type IconName } from './icons';
import { pressOf } from './press';

export interface ButtonProps {
  /** One verb. */
  children: string;
  onPress(press: Press): void;
  /** `main` (accent, one per screen, the default) · `ink` (black) · `quiet` (white with a hairline) · `soft` (accent laid thinly) */
  look?: 'main' | 'ink' | 'quiet' | 'soft';
  icon?: IconName;
  /** An arrow at the end: it leads somewhere. */
  arrow?: boolean;
  /** Something is on its way: breathes and takes no more taps. */
  busy?: boolean;
  disabled?: boolean;
  /** 56 px by default, `small` 44 px. */
  size?: 'big' | 'small';
  /** Side by side: share of the width. */
  grow?: number;
  label?: string;
  morph?: string;
  /** A colour of its own, only for a door to another world or a place. */
  tone?: Tone;
  className?: string;
}

const LOOK_OF: Partial<Record<Tone, NonNullable<ButtonProps['look']>>> = { yes: 'main', action: 'main', active: 'ink', flip: 'main', card: 'quiet', block: 'quiet', no: 'quiet', tint: 'soft', deep: 'soft', number: 'soft', open: 'soft', nav: 'quiet' };

/** One thing to do, one verb. */
export function Button({ children, onPress, look, icon, arrow, busy = false, disabled = false, size = 'big', grow, label, morph, tone, className }: ButtonProps) {
  const el = useRef<HTMLButtonElement>(null);
  const as = look ?? (tone ? LOOK_OF[tone] : 'main');
  const off = disabled || busy;
  return (
    <button
      ref={el}
      type="button"
      className={`k-button ${className ?? ''}`}
      data-look={as}
      data-size={size}
      data-press=""
      data-busy={busy || undefined}
      data-hug={grow === 0 || undefined}
      {...(!as && { 'data-tone': tone })}
      {...(morph && { 'data-morph': morph })}
      aria-disabled={off || undefined}
      aria-label={label}
      style={{ '--grow': grow ?? 1 } as CSSProperties}
      onPointerDown={() => !off && feel('ugiecie')}
      onClick={(event) => {
        if (off || !el.current) return void (disabled && feel('opor'));
        onPress(pressOf(event, el.current, morph));
      }}
    >
      {icon ? <Icon name={icon} size={18} weight={2} /> : null}
      <span>{children}</span>
      {arrow ? <Icon name="arrow" size={17} weight={2.2} /> : null}
    </button>
  );
}

export interface IconButtonProps {
  icon: IconName;
  /** What it does, for a screen reader. */
  label: string;
  onPress(press: Press): void;
  /** `paper`: white with a hairline (default) · `soft` · `ink` · `acc` · `glass`: on a photograph · `bare` */
  look?: 'paper' | 'soft' | 'ink' | 'acc' | 'glass' | 'bare';
  /** px, 44 by default. A smaller one still answers 44 px under the finger. */
  size?: number;
  /** A saved bookmark: filled, and it pops when it becomes so. */
  on?: boolean;
  /** A small number in the corner. */
  badge?: number;
  disabled?: boolean;
  className?: string;
}

/** A rounded square with an icon. */
export function IconButton({ icon, label, onPress, look = 'paper', size = 44, on, badge, disabled, className }: IconButtonProps) {
  return (
    <button
      type="button"
      className={`k-iconbutton ${className ?? ''}`}
      data-look={look}
      data-press=""
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      style={{ width: size, height: size }}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        feel('dotyk');
        onPress(pressOf(event, event.currentTarget));
      }}
    >
      <Icon key={String(on)} name={icon} size={size < 40 ? 16 : 18} filled={on ?? false} {...(on && { className: 'k-pop' })} />
      {badge ? <b className="k-badge" key={badge}>{badge}</b> : null}
    </button>
  );
}

/** Closes what has been opened. */
export function CloseButton({ onPress, label }: { onPress(): void; label?: string }) {
  const t = useT(copy);
  return <IconButton icon="close" label={label ?? t('close')} onPress={onPress} className="k-x" />;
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
