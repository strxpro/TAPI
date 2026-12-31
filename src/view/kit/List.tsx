import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { feel } from '../feel/feel';
import { useDrag } from '../motion/gestures';
import { clamp, onDraw, rubber, Spring, SPRINGS } from '../motion/spring';
import type { Tone } from '../theme/tokens';
import type { Press } from './Block';
import { Icon, type IconName } from './icons';
import { pressOf } from './press';

export interface ListProps {
  children: ReactNode;
  tone?: Tone;
  /** Names the group: one line above the rows, inside the block. */
  title?: ReactNode;
  /** At the right end of the title. */
  aside?: ReactNode;
  /** Takes the free room and scrolls inside. Otherwise it is as high as its rows. */
  scroll?: boolean;
  grow?: number;
  label?: string;
}

/** Rows in one field, a line between them. */
export function List({ children, tone = 'card', title, aside, scroll = false, grow = 1, label }: ListProps) {
  return (
    <div className="k-list" data-tone={tone} data-scroll={scroll || undefined} data-hug={!scroll || undefined} style={{ '--grow': grow } as CSSProperties}>
      <div className="k-list-in">
        {title || aside ? <div className="k-list-title k-text k-small"><h2>{title}</h2><div>{aside}</div></div> : null}
        <ul className="k-rows" aria-label={label ?? (typeof title === 'string' ? title : undefined)}>{children}</ul>
      </div>
    </div>
  );
}

export interface SwipeAction {
  /** One word. */
  name: string;
  tone: Tone;
  onAct(): void;
}
export interface ItemProps {
  /** The main thing of the row. */
  children: ReactNode;
  /** Under it, smaller. */
  sub?: ReactNode;
  /** At the left edge: a line icon in a soft square. */
  icon?: IconName;
  /** At the left edge instead of an icon: `<Person>` or a small `<Photo size={44}>`. */
  start?: ReactNode;
  /** At the right edge: a price, a state, a number. */
  end?: ReactNode;
  onPress?(press: Press): void;
  /** An arrow at the end: leads to another screen. By itself when the row has an icon and can be tapped. */
  arrow?: boolean;
  morph?: string;
  label?: string;
  /** Chosen, or not read yet: a stronger step of tone. */
  strong?: boolean;
  disabled?: boolean;
  /**
   * Pull the row left. Only a shortcut: the same thing must be possible inside the opened row, so a keyboard
   * and a screen reader get there too. Delete with "Cofnij" (`say`).
   */
  swipe?: SwipeAction;
}

export function Item({ children, sub, icon, start, end, onPress, arrow = icon !== undefined && onPress !== undefined, morph, label, strong, disabled, swipe }: ItemProps) {
  const row = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLSpanElement>(null);
  const [x] = useState(() => new Spring(0, SPRINGS.recoil));
  const from = useRef(0);
  const far = useRef(false);
  useEffect(() => {
    if (!swipe) return;
    const off = onDraw(() => {
      if (row.current) row.current.style.transform = x.p ? `translateX(${x.p.toFixed(1)}px)` : '';
      // At rest its colour would shine through at the round corners.
      if (under.current) under.current.style.visibility = x.p < -0.5 ? 'visible' : 'hidden';
    });
    return () => {
      off();
      x.stop();
    };
  }, [x, swipe === undefined]);
  const drag = useDrag({
    axis: 'x',
    disabled: !swipe || Boolean(disabled),
    onStart({ dx }) {
      if (dx > 0 && x.p === 0) return false;
      from.current = x.p - dx;
      far.current = false;
      return true;
    },
    onMove({ dx }) {
      const at = from.current + dx;
      x.set(at > 0 ? rubber(at, 40) : at);
      const now = -x.p > (row.current?.offsetWidth ?? 300) * 0.42;
      if (now !== far.current) feel((far.current = now) ? 'zatrzask' : 'przeskok');
    },
    onEnd({ vx, cancelled }) {
      const width = row.current?.offsetWidth ?? 300;
      if (!cancelled && swipe && -(x.p + vx * 0.18) > width * 0.42) {
        x.tune(SPRINGS.decide).to(-width - 12, clamp(vx, -4000, 0));
        feel('rozped');
        setTimeout(() => {
          swipe.onAct();
          // Still here: it was not a removal, or it failed.
          setTimeout(() => x.tune(SPRINGS.recoil).to(0), 260);
        }, 220);
      } else x.tune(SPRINGS.recoil).to(0, vx);
    },
  });
  const press = (event: MouseEvent<HTMLElement>) => {
    feel('dotyk');
    onPress?.(pressOf(event, event.currentTarget, morph));
  };
  const inside = (
    <>
      {start ? <span className="k-item-start">{start}</span> : icon ? <span className="k-square"><Icon name={icon} size={20} weight={2.1} /></span> : null}
      <span className="k-item-body">
        <span className="k-item-main">
          <span className="k-item-name">{children}</span>
          {sub ? <span className="k-item-sub">{sub}</span> : null}
        </span>
        {end !== undefined && end !== null ? <span className="k-item-end k-text k-small">{end}</span> : null}
      </span>
      {arrow ? <Icon name="next" size={16} className="k-item-arrow" /> : null}
    </>
  );
  const props = { className: 'k-item', 'data-strong': strong || undefined, ...(morph && { 'data-morph': morph }) };
  return (
    <li className="k-item-row">
      {swipe ? <span ref={under} className="k-item-under k-text k-small" style={{ visibility: 'hidden' }} data-tone={swipe.tone} aria-hidden="true">{swipe.name}</span> : null}
      <div ref={row} className="k-item-slide" onPointerDown={drag.onPointerDown} style={swipe ? drag.style : undefined}>
        {onPress ? <button type="button" {...props} data-press="" aria-label={label} disabled={disabled} onClick={press}>{inside}</button> : <div {...props} aria-label={label}>{inside}</div>}
      </div>
    </li>
  );
}
