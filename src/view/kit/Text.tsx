import type { CSSProperties, ReactNode } from 'react';

/** sub 17 · row 16/600 · body 15 · small 13 · note 13, grey · quote (someone else's voice) 17 */
export type TextKind = 'row' | 'sub' | 'body' | 'small' | 'quote' | 'note';

export interface TextProps {
  children: ReactNode;
  kind?: TextKind;
  align?: 'start' | 'middle' | 'end';
  /** Long reading (terms, a chat): more air between lines, can be selected. */
  read?: boolean;
  /** Cut after this many lines. Never for the name of a venue. */
  lines?: number;
  as?: 'p' | 'span' | 'div' | 'h1' | 'h2' | 'h3' | 'label' | 'li';
  id?: string;
  className?: string;
  style?: CSSProperties;
}

/** A sentence. */
export function Text({ children, kind = 'sub', align, read, lines, as: Tag = 'p', id, className, style }: TextProps) {
  return (
    <Tag
      id={id}
      className={`k-text k-${kind} ${className ?? ''}`}
      data-align={align}
      data-read={read || undefined}
      style={lines ? { ...style, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' } : style}
    >
      {children}
    </Tag>
  );
}

/** Two texts at the two ends of a line: a name and a price, a title and a state. */
export function Pair({ children, kind = 'sub', className }: { children: ReactNode; kind?: TextKind; className?: string }) {
  return <div className={`k-pair k-text k-${kind} ${className ?? ''}`}>{children}</div>;
}
