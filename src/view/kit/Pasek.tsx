import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { feel } from '../feel/feel';
import { slideOver } from '../motion/slide';
import { clamp } from '../motion/spring';
import { shareOut, Strip } from '../motion/strip';
import { barwa, type Barwa } from '../theme/tokens';
import { Icon, type IconName } from './icons';
import { fontReady } from './lettering';
import { watchSize } from './okno/watch';

/** Arrows walk through a group of radios, as everywhere else. */
export function walk(event: KeyboardEvent<HTMLElement>): void {
  const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  if (!by) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]:not([aria-disabled])')];
  const at = all.indexOf(document.activeElement as HTMLElement);
  const next = all[(at + by + all.length) % all.length];
  if (at < 0 || !next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

export interface PasekOption<T extends string> {
  id: T;
  name: string;
  /** What it says while it is narrow: "Pt" for "piątek". */
  short?: string;
  icon?: IconName;
  /** Something drawn, in the place of the icon. */
  art?: ReactNode;
  /** A small second line: a date, "wolne", a count. */
  note?: string;
  disabled?: boolean;
  /** For a screen reader, when the name is a sign. */
  label?: string;
  /** Chosen, it takes this colour instead of ink. */
  hue?: Barwa;
}
export interface PasekProps<T extends string> {
  options: readonly PasekOption<T>[];
  value: NoInfer<T> | null;
  onChange(value: NoInfer<T>): void;
  label: string;
  /** Share of the row the chosen field takes at least. By itself it follows the number of fields. */
  share?: number;
  /** px: tabs 48, days and hours 50, categories 54. */
  height?: number;
  /** Fields of one width (days, hours) or as wide as their words (tabs, the default). */
  even?: boolean;
  className?: string;
}

const GAP = 5;
const shareFor = (n: number) => (n < 3 ? 0.56 : n === 3 ? 0.4 : n === 4 ? 0.34 : 0.3);
/** Room beside the words: comfortable, then tight. */
const PADS = [12, 7] as const;
/** The same in a row that scrolls: the first that lets the edge of the phone cut a field, never the gap between two. Otherwise nobody knows that there is more. */
const ROLL_PADS = [14, 11, 17] as const;

interface Plan {
  total: number;
  least: number[];
  wish: number[];
  /** Wide enough for the long name. */
  long: number[];
}

/**
 * One of a few in a rubber row: the chosen field grows and the others give way, the nearest the most. A finger may
 * slide across. When the words do not fit even in two lines, the row scrolls.
 */
export function Pasek<T extends string>({ options, value, onChange, label, share, height = 48, even = false, className }: PasekProps<T>) {
  const host = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const state = useRef({ plan: null as Plan | null, strip: null as Strip | null, goal: [] as { x: number; w: number }[], held: -1, handled: 0, rolls: false });
  const chosen = options.findIndex((option) => option.id === value);
  const now = useRef({ options, chosen, onChange, share, even });
  now.current = { options, chosen, onChange, share, even };
  const words = options.map(({ name, short, note, icon, art }) => `${name}|${short ?? ''}|${note ?? ''}|${icon ?? ''}|${art ? 1 : 0}`).join('‖');

  /** Widths with this field big. */
  const sharesOf = useCallback((at: number): number[] => {
    const { plan } = state.current;
    if (!plan) return [];
    const part = now.current.share ?? shareFor(plan.least.length);
    return shareOut({ total: plan.total, wish: plan.wish, least: plan.least, at, big: at < 0 ? 0 : Math.max(plan.total * part, plan.long[at]!) });
  }, []);
  /** Puts the real buttons where they will be; the drawing travels there by itself. */
  const lay = useCallback((jump: boolean) => {
    const box = row.current;
    const own = state.current;
    if (!box || !own.plan) return;
    const widths = sharesOf(now.current.chosen);
    let edge = 0;
    own.goal = widths.map((w) => ({ x: (edge += w) - w, w }));
    [...box.children].forEach((cell, i) => {
      const { x, w } = own.goal[i]!;
      Object.assign((cell as HTMLElement).style, { left: `${x.toFixed(2)}px`, width: `${(w - GAP).toFixed(2)}px` });
    });
    if (own.held < 0) own.strip?.to(widths, jump);
    own.strip?.again();
    if (own.rolls && host.current && now.current.chosen >= 0) {
      const { x, w } = own.goal[now.current.chosen]!;
      host.current.scrollTo({ left: box.offsetLeft + x + w / 2 - host.current.clientWidth / 2, behavior: jump ? 'instant' : 'smooth' });
    }
  }, [sharesOf]);
  /** Asks the letters how much room they need. */
  const measure = useCallback(() => {
    const box = row.current;
    const own = state.current;
    if (!box || !host.current) return;
    // A row that scrolls reaches the edges of the screen: what it takes there is padding, not room for the words.
    const skin = getComputedStyle(host.current);
    const edges = parseFloat(skin.paddingLeft) + parseFloat(skin.paddingRight);
    const room = host.current.clientWidth - edges + GAP;
    if (room <= GAP) return;
    const cells = [...box.children] as HTMLElement[];
    delete box.dataset.lines;
    const wide = (cell: HTMLElement, name: string) => cell.querySelector<HTMLElement>(name)?.offsetWidth ?? 0;
    // A sign that hangs on the corner takes no room beside the words.
    const extra = cells.map((cell) => {
      const art = cell.querySelector<HTMLElement>('.k-pasek-art');
      return art && getComputedStyle(art).position !== 'absolute' ? art.offsetWidth + 6 : 0;
    });
    const sizes = () => cells.map((cell, i) => ({ long: wide(cell, '.k-pasek-long') + extra[i]!, short: (wide(cell, '.k-pasek-short') || wide(cell, '.k-pasek-long')) + extra[i]! }));
    let size = sizes();
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    const need = (pad: number) => size.map(({ short }) => Math.max(44 + (cells.length > 6 ? 0 : GAP), short + 2 * pad + GAP));
    let least = need(PADS[0]);
    if (sum(least) > room) least = need(PADS[1]);
    if (sum(least) > room && !now.current.even) {
      box.dataset.lines = '2';
      size = sizes();
      least = need(PADS[1]);
    }
    own.rolls = sum(least) > room;
    if (own.rolls) {
      delete box.dataset.lines;
      size = sizes();
      const seen = room - GAP + (parseFloat(skin.getPropertyValue('--bleed')) || 0);
      const cuts = (pad: number) => {
        let edge = 0;
        return need(pad).some((w) => (edge += w) - w + 18 < seen && seen < edge - GAP - 8);
      };
      least = need(ROLL_PADS.find(cuts) ?? ROLL_PADS[0]);
    }
    const long = size.map(({ long: w }) => w + 2 * (PADS[0] + 2) + GAP);
    const spare = own.rolls ? Math.max(0, ...long.map((w, i) => w - least[i]!)) : 0;
    host.current.toggleAttribute('data-rolls', own.rolls);
    own.plan = { total: own.rolls ? sum(least) + spare : room, least, wish: now.current.even ? least.map(() => 1) : least.map((w) => w + 14), long };
    box.style.width = `${own.plan.total - GAP}px`;
    box.style.setProperty('--pasek-w', `${own.plan.total}px`);
    lay(true);
  }, [lay]);

  useLayoutEffect(() => {
    const own = state.current;
    own.strip = new Strip((x, w) => {
      const { plan, goal } = own;
      const box = row.current;
      if (!plan || !box) return;
      [...box.children].forEach((cell, i) => {
        const [skin, word] = cell.children as unknown as [HTMLElement, HTMLElement];
        const at = goal[i]!;
        const wide = w[i]! - GAP;
        skin.style.transform = `translateX(${(x[i]! - at.x).toFixed(2)}px)`;
        skin.style.clipPath = `inset(0 ${Math.max(0, plan.total - wide).toFixed(2)}px 0 0 round var(--pasek-r))`;
        word.style.transform = `translateX(${(x[i]! + w[i]! / 2 - at.x - at.w / 2).toFixed(2)}px)`;
        const [long, short] = [word.querySelector<HTMLElement>('.k-pasek-long'), word.querySelector<HTMLElement>('.k-pasek-short')];
        if (long && short) {
          // One or the other, never both: the change itself is a short fade in the stylesheet.
          const whole = w[i]! >= plan.long[i]! - 14;
          long.style.opacity = whole ? '1' : '0';
          short.style.opacity = whole ? '0' : '1';
        }
      });
    });
    return () => own.strip?.end();
  }, []);
  useLayoutEffect(() => {
    measure();
    let alive = true;
    void fontReady.then(() => alive && measure());
    const off = host.current ? watchSize(host.current, measure) : undefined;
    return () => {
      alive = false;
      off?.();
    };
  }, [words, measure]);
  useLayoutEffect(() => lay(false), [chosen, lay]);

  const pick = useCallback((i: number) => {
    const option = now.current.options[i];
    if (!option) return;
    if (option.disabled) return feel('odmowa');
    if (i === now.current.chosen) return;
    feel('zatrzask');
    now.current.onChange(option.id);
  }, []);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const own = state.current;
    const swell = (i: number) => {
      own.held = i;
      own.strip?.to(sharesOf(i < 0 ? now.current.chosen : i));
      [...(row.current?.children ?? [])].forEach((cell, j) => cell.toggleAttribute('data-held', j === i));
    };
    return slideOver(el, {
      at: (x) => (own.rolls ? own.goal.findIndex((cell) => x + el.scrollLeft < cell.x + cell.w) : (own.strip?.at(x) ?? -1)),
      over(i) {
        // A row that scrolls belongs to the scroll: a finger that passes over it chooses nothing.
        if (own.rolls || now.current.options[i]?.disabled) return;
        if (own.held >= 0 && own.held !== i) feel('przeskok');
        swell(i);
      },
      pick(i) {
        const was = own.held;
        if (own.rolls) return;
        own.handled = performance.now();
        own.held = -1;
        swell(-1);
        pick(was >= 0 ? was : i);
      },
      off: () => swell(-1),
    });
  }, [pick, sharesOf]);

  return (
    <div ref={host} className={`k-pasek k-segments ${className ?? ''}`} role="radiogroup" aria-label={label} onKeyDown={walk} style={{ '--pasek-h': `${height}px` } as CSSProperties}>
      <div ref={row} className="k-pasek-row" role="presentation">
        {options.map(({ id, name, short, icon, art, note, disabled, label: spoken, hue }, i) => {
          const on = i === chosen;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              data-press=""
              data-option={id}
              data-on={on || undefined}
              aria-checked={on}
              aria-label={spoken ?? (short || note ? [name, note].filter(Boolean).join(', ') : undefined)}
              aria-disabled={disabled || undefined}
              tabIndex={on || (chosen < 0 && i === 0) ? 0 : -1}
              {...(hue !== undefined && barwa(hue))}
              data-painted={hue !== undefined || undefined}
              onClick={(event) => {
                // The finger has already chosen; this click is of the same touch.
                if (event.detail && performance.now() - state.current.handled < 400) return;
                pick(i);
              }}
            >
              <i className="k-pasek-skin" aria-hidden="true"><i /></i>
              <span className="k-pasek-word">
                {art || icon ? <span className="k-pasek-art">{art ?? <Icon name={icon!} size={18} weight={2.2} filled={on} />}</span> : null}
                <span className="k-pasek-names">
                  <span className="k-pasek-long">{name}</span>
                  {short ? <span className="k-pasek-short" aria-hidden="true">{short}</span> : null}
                  {note ? <small>{note}</small> : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
