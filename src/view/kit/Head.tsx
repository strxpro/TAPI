import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CloseButton } from './Button';
import { setCompact } from './compact';

/** From here on the small bar replaces the big title, px. */
const AWAY = 96;

export interface PageHeadProps {
  /** A line of data over the title: the day and the hour, a place. Never a slogan. */
  eyebrow?: ReactNode;
  title: string;
  sub?: ReactNode;
  /** What stands in the bar once the page has been scrolled. Default: the title. */
  small?: string;
  /** In the small bar at the left, e.g. a search button, and at the right beside the avatar. */
  tool?: ReactNode;
  end?: ReactNode;
  /** `false` on a screen opened from another one: its × stays in reach by itself, there is no avatar and no small bar. */
  bar?: boolean;
}

/**
 * The head of a tab: a line of data and a title. The right corner belongs to the avatar that the shell draws
 * (`--avatar-room`). When the page is scrolled a bar 52 px high takes over and the avatar becomes smaller with it.
 */
export function PageHead({ eyebrow, title, sub, small, tool, end, bar = true }: PageHeadProps) {
  const head = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const view = head.current?.closest('.k-view');
    if (!view || !bar) return;
    let now = false;
    const look = () => {
      const next = view.scrollTop > (now ? AWAY - 24 : AWAY);
      if (next === now) return;
      setAway((now = next));
      setCompact(next);
    };
    look();
    view.addEventListener('scroll', look, { passive: true });
    return () => {
      view.removeEventListener('scroll', look);
      setCompact(false);
    };
  }, [bar]);
  return (
    <>
      {bar ? <div className="k-pagebar" data-on={away || undefined}>
        <div inert={!away}>
          {tool}
          <span aria-hidden="true" data-small={small ? '' : undefined}>{small ?? title}</span>
          {end}
        </div>
      </div> : null}
      <header ref={head} className="k-pagehead" data-bare={!bar || undefined}>
        {eyebrow ? <p className="k-eyebrow">{eyebrow}</p> : null}
        <h1 data-long={title.length > 13 || undefined}>{title}</h1>
        {sub ? <p className="k-pagehead-sub">{sub}</p> : null}
      </header>
    </>
  );
}

/** Names a part of a screen. `aside`: a number, "Wszystkie" as a `TextButton`. */
export function SectionHead({ children, aside, sub, live }: { children: string; aside?: ReactNode; sub?: ReactNode; /** The count is true at this moment: a small pin stands beside it. */ live?: boolean }) {
  return (
    <div className="k-section">
      <h2>{children}</h2>
      {aside !== undefined && aside !== null ? <div className="k-section-aside">{live ? <i className="k-live" /> : null}{aside}</div> : null}
      {sub ? <p>{sub}</p> : null}
    </div>
  );
}

/** The head of a sheet: a title, one word at the right ("Wyczyść"), and with `onClose` the round × in the corner. The shell draws the handle above it. */
export function SheetHead({ title, eyebrow, action, sub, onClose }: { title: string; eyebrow?: ReactNode; action?: ReactNode; sub?: ReactNode; onClose?(): void }) {
  return (
    <header className="k-sheethead">
      <div>
        {eyebrow ? <p className="k-eyebrow" data-acc="">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {sub ? <p className="k-pagehead-sub">{sub}</p> : null}
      </div>
      {action}
      {onClose ? <CloseButton look="ink" onPress={onClose} /> : null}
    </header>
  );
}

/** A small line that names data: "Kategoria", "Dzielnica". */
export function Eyebrow({ children, acc }: { children: ReactNode; acc?: boolean }) {
  return <p className="k-eyebrow" data-acc={acc ? '' : undefined}>{children}</p>;
}

/** "Krok 2 z 4" as thin segments: done, now (longer), still to come. */
export function Steps({ at, of, label }: { /** From 1. */ at: number; of: number; label: string }) {
  return (
    <div className="k-steps" role="img" aria-label={label}>
      {Array.from({ length: of }, (_, i) => <i key={i} data-now={i + 1 === at || undefined} data-done={i + 1 < at || undefined} />)}
    </div>
  );
}
