import type { ReactNode } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import type { Tone } from '../theme/tokens';
import { Block, type Press } from './Block';
import { copy } from './copy';
import { Word } from './Word';

export interface ButtonProps {
  /** One verb. */
  children: string;
  onPress(press: Press): void;
  tone?: Tone;
  /** Something is on its way: breathes and takes no more taps. */
  busy?: boolean;
  disabled?: boolean;
  /** 72 px by default, `small` 52 px. Inside a stack of fixed height give `grow` instead. */
  size?: 'big' | 'small';
  grow?: number;
  label?: string;
  morph?: string;
}

/** One thing to do, one verb. */
export function Button({ children, onPress, tone = 'active', busy = false, disabled = false, size = 'big', grow, label, morph }: ButtonProps) {
  const height = size === 'big' ? 72 : 52;
  return (
    <Block
      tone={tone}
      radius={size === 'big' ? 32 : 26}
      grow={grow ?? 1}
      {...(grow === undefined && { style: { minHeight: height, maxHeight: height, flexShrink: 0 } })}
      pad={size === 'big' ? '16px 20px' : '14px 18px'}
      disabled={disabled || busy}
      className={busy ? 'k-button k-breathe' : 'k-button'}
      onPress={onPress}
      {...(label && { label })}
      {...(morph && { morph })}
    >
      <Word align="middle" valign="middle" max={110}>{children}</Word>
    </Block>
  );
}

/** The only icon of the app. */
export function CloseButton({ onPress, label }: { onPress(): void; label?: string }) {
  const t = useT(copy);
  return (
    <button
      type="button"
      className="k-x"
      data-press=""
      aria-label={label ?? t('close')}
      onClick={() => {
        feel('dotyk');
        onPress();
      }}
    />
  );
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
