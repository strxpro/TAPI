import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { fitName, lettersReady, whenLetters } from './measure';
import { watchSize } from './watch';

export interface NazwaProps {
  children: string;
  /** Size of the letters in px when there is room, at the usual text size of the phone. Default 64. */
  max?: number;
  lines?: number;
  /** Room in px. By itself the width of the parent, and as high as it gets. */
  width?: number;
  height?: number;
  as?: 'h1' | 'h2' | 'h3' | 'b' | 'span';
  className?: string;
  style?: CSSProperties;
}

/** How much bigger the person has made the letters on the phone. */
export const zoom = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

/** The name of a place, as wide as the place it is given. It stands above a window or in front of it, never half behind. */
export function Nazwa({ children: text, max = 64, lines = 3, width: given, height, as: Tag = 'h2', className, style }: NazwaProps) {
  const el = useRef<HTMLHeadingElement>(null);
  const [own, setOwn] = useState(0);
  const [, again] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    if (given !== undefined || !el.current) return;
    setOwn(el.current.clientWidth);
    return watchSize(el.current, ({ w }) => setOwn(w));
  }, [given]);
  useEffect(() => {
    if (!lettersReady()) void whenLetters.then(again);
  }, []);
  const width = given ?? own;
  const ready = lettersReady();
  const made = useMemo(() => fitName(text, width, { max: max * zoom(), lines, height }), [text, width, max, lines, height, ready]);
  return (
    <Tag ref={el} className={`nazwa ${className ?? ''}`} style={{ ...(given !== undefined && { width: given }), ...style }}>
      {made.length
        ? made.map(({ text: line, size, stretch }, i) => (
            <span key={i} style={{ fontSize: `${size.toFixed(2)}px`, fontStretch: `${stretch.toFixed(1)}%` }}>{i < made.length - 1 ? `${line} ` : line}</span>
          ))
        : <span>{text}</span>}
    </Tag>
  );
}
