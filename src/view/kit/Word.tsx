import type { CSSProperties } from 'react';

export interface WordProps {
  /** One or two words, a name or a number. `\n` forces a new line. */
  children: string | number;
  /** How much room it gets on a drawn surface, px. The letters follow it within the sizes of the app. */
  height?: number;
  align?: 'start' | 'middle' | 'end';
  valign?: 'top' | 'middle' | 'bottom';
  weight?: number;
  /** Highest letters allowed, font size in px. */
  maxSize?: number;
  /** A headline of the screen: 1, or of a part of it: 2, 3. */
  heading?: 1 | 2 | 3;
  /** What a screen reader says instead of the letters. */
  label?: string;
  className?: string;
  style?: CSSProperties;
  /** Kept for screens that have not been rebuilt yet; the size of a word no longer follows its box. */
  grow?: number;
  tall?: boolean;
  max?: number;
  lines?: number;
}

const NUMBER = /^[−–+-]?[\d\s.,:/%×–-]+(?:zł|pkt|min|h|km|m|%)?$/;

function look(text: string, heading: WordProps['heading'], height: number | undefined): string {
  if (heading === 1) return text.length > 26 ? 'section' : 'title';
  if (heading === 2) return text.length > 34 ? 'sub' : 'section';
  if (heading === 3) return 'sub';
  if (NUMBER.test(text)) return height !== undefined && height >= 100 ? 'hero' : 'number';
  return height !== undefined && height >= 72 ? 'section' : 'sub';
}

/** A heading, a name or a number in Archivo, in one of the fixed sizes of the app. */
export function Word({ children, height, heading, label, className, style, align, valign = 'bottom', weight, maxSize }: WordProps) {
  const text = String(children);
  const lines = text.split('\n');
  return (
    <span
      className={`k-word ${className ?? ''}`}
      data-size={look(text, heading, height)}
      data-align={align}
      data-valign={valign}
      style={{ ...(maxSize !== undefined && { '--most': `${maxSize}px` }), ...(weight !== undefined && { fontWeight: Math.min(weight, 700) }), ...style } as CSSProperties}
      {...(heading ? { role: 'heading', 'aria-level': heading } : label ? { role: 'img' } : {})}
      {...(label && { 'aria-label': label })}
    >
      {lines.map((line, i) => (
        <span key={i}>{i < lines.length - 1 ? `${line} ` : line}</span>
      ))}
    </span>
  );
}
