import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { fit, isFontReady, whenFont, type FitOptions } from './lettering';

export interface WordProps extends Omit<FitOptions, 'maxSize'> {
  /** One or two words, or a number. `\n` forces a new line. */
  children: string | number;
  /** Height in px, where the block does not give one (a scrolling screen). */
  height?: number;
  /** Share of the free room, like `grow` of a block. */
  grow?: number;
  /** `true`: letters may be pulled up to the full height of a narrow block. */
  tall?: boolean;
  /** Highest letters allowed, font size in px. */
  maxSize?: number;
  /** A headline of the screen: 1, or of a part of it: 2, 3. */
  heading?: 1 | 2 | 3;
  /** What a screen reader says instead of the letters. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** A word that takes the shape of its block: first the width of the letters, then their height. */
export function Word({ children, height, grow = 1, tall = false, heading, label, className, style, align, valign, weight, max, maxSize, lines }: WordProps) {
  const box = useRef<HTMLSpanElement>(null);
  const size = useRef<{ w: number; h: number } | null>(null);
  const text = String(children);
  const options = useRef<FitOptions & { text: string; tall: boolean }>({ text, tall });
  options.current = { text, tall, ...(align && { align }), ...(valign && { valign }), ...(weight && { weight }), ...(max && { max }), ...(maxSize && { maxSize }), ...(lines && { lines }) };

  const draw = useRef(() => {
    const el = box.current;
    if (!el || !size.current) return;
    const { text: now, tall: pull, ...how } = options.current;
    const { w, h } = size.current;
    const placed = fit(now, w, h, how);
    const spans = [...el.children] as HTMLElement[];
    placed.forEach((line, i) => {
      let span = spans[i];
      if (!span) {
        span = document.createElement('span');
        el.append(span);
      }
      // The space keeps the words apart for a screen reader and for a test.
      const content = i < placed.length - 1 ? `${line.text} ` : line.text;
      if (span.textContent !== content) span.textContent = content;
      const s = span.style;
      s.fontSize = `${line.size.toFixed(2)}px`;
      s.fontStretch = `${line.stretch.toFixed(2)}%`;
      s.left = `${line.left.toFixed(2)}px`;
      s.top = `${line.top.toFixed(2)}px`;
      s.transform = '';
    });
    spans.slice(placed.length).forEach((span) => span.remove());
    if (pull && placed.length === 1 && placed[0]) {
      const letters = placed[0].size * 0.8;
      const up = Math.min(4, (h * 0.94) / letters);
      const span = el.children[0] as HTMLElement;
      span.style.top = `${(h - placed[0].size) / 2 - placed[0].size * 0.06}px`;
      if (up > 1.15) span.style.transform = `scaleY(${up.toFixed(3)})`;
    }
    el.style.visibility = isFontReady() ? '' : 'hidden';
  }).current;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    size.current = { w: el.clientWidth, h: el.clientHeight };
    draw();
    // Fires after layout and before paint: the word is never seen in the wrong size.
    const observer = new ResizeObserver(() => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      if (next.w === size.current?.w && next.h === size.current.h) return;
      size.current = next;
      draw();
    });
    observer.observe(el);
    const off = whenFont(draw);
    return () => {
      observer.disconnect();
      off();
    };
  }, [draw]);
  useLayoutEffect(draw, [draw, text, tall, align, valign, weight, max, maxSize, lines]);

  return (
    <span
      ref={box}
      className={`k-word ${className ?? ''}`}
      style={{ '--grow': grow, ...(height !== undefined && { flex: 'none', height }), ...(weight && { fontWeight: weight }), ...style } as CSSProperties}
      {...(heading ? { role: 'heading', 'aria-level': heading } : label ? { role: 'img' } : {})}
      {...(label && { 'aria-label': label })}
    />
  );
}
