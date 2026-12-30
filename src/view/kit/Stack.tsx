import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';

export interface StackProps {
  children: ReactNode;
  /** Side by side only: share of the width. */
  grow?: number;
  /** Least height in px; the content may need more. */
  height?: number;
  /** Distance between cards, px. Default 10. */
  gap?: number;
  className?: string;
  style?: CSSProperties;
  role?: string;
  onKeyDown?(event: KeyboardEvent<HTMLElement>): void;
  'aria-label'?: string;
}

const pack = (axis: 'k-stack' | 'k-line') =>
  function Pack({ children, grow = 1, height: _height, gap, className, style, ...rest }: StackProps) {
    return (
      <div className={`${axis} ${className ?? ''}`} style={{ '--grow': grow, ...(gap !== undefined && { gap }), ...style } as CSSProperties} {...rest}>
        {children}
      </div>
    );
  };

/** Cards one under another, each as high as what is in it. */
export const Stack = pack('k-stack');
/** Cards side by side, all as high as the highest. */
export const Line = pack('k-line');
