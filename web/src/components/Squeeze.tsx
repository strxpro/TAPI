import type { CSSProperties, ReactNode } from 'react';
import { corners, resting, squeeze, type Plan, type Shape } from '@/lib/squeeze';
import q from '@/styles/squeeze.module.css';

export interface Tile {
  key: string;
  tone: string;
  shape?: Shape;
  href?: string;
  /** Shared with the page behind the link: the block grows into it. */
  morph?: string;
  body: ReactNode;
}
interface Props {
  tiles: Tile[];
  small: Plan;
  wide: Plan;
  children?: ReactNode;
  label?: string;
}

/** What the server assumes. The browser measures and corrects by a few pixels. */
const PHONE = { w: 378, h: 700 };
const DESK = { w: 1428, h: 800 };

function first(plan: Plan, size: { w: number; h: number }, shapes: Shape[], letter: 's' | 'b'): CSSProperties[] {
  const rest = resting(plan, size.w, size.h);
  return squeeze(plan, size.w, size.h, 0).map((rect, i) => {
    const { w, h } = rest[i] ?? rect;
    const [sx, sy] = [rect.w / w, rect.h / h];
    const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
    return {
      [`--${letter}w`]: pct(w / size.w),
      [`--${letter}h`]: pct(h / size.h),
      [`--${letter}t`]: `translate(${pct(rect.x / w)},${pct(rect.y / h)}) scale(${sx.toFixed(4)},${sy.toFixed(4)})`,
      [`--${letter}r`]: corners(shapes[i] ?? 'soft', rect, sx, sy, 44),
      [`--${letter}o`]: rect.h < 60 || rect.w < 60 ? 0 : 1,
    } as CSSProperties;
  });
}

/**
 * Blocks in a space of a fixed volume. Scrolling opens them one after another while the rest squeezes into
 * strips. Without scripts or with less motion it is a plain wall of the same blocks.
 */
export function Squeeze({ tiles, small, wide, children, label }: Props) {
  const shapes = tiles.map((tile) => tile.shape ?? 'soft');
  const [phone, desk] = [first(small, PHONE, shapes, 's'), first(wide, DESK, shapes, 'b')];
  const plan = (p: Plan) => JSON.stringify(p);
  return (
    <div className={q.track} data-squeeze="" data-small={plan(small)} data-wide={plan(wide)} style={{ '--ss': small.along === 'rows' ? small.rows.length : tiles.length, '--bs': wide.along === 'rows' ? wide.rows.length : tiles.length } as CSSProperties}>
      <div className={q.stage}>
        <ul className={q.wall} role="list" aria-label={label}>
          {tiles.map((tile, i) => (
            <li key={tile.key} className={q.tile} data-tile="" data-tone={tile.tone} data-shape={shapes[i]} style={{ ...phone[i], ...desk[i], ...(tile.morph ? { viewTransitionName: tile.morph } : {}) }}>
              {tile.href
                ? <a className={q.face} href={tile.href} draggable={false}>{tile.body}</a>
                : <div className={q.face}>{tile.body}</div>}
            </li>
          ))}
        </ul>
        {children}
      </div>
    </div>
  );
}
