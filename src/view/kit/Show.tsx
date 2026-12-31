/** Things that only show: bars, a code, a stamp, a person. */
import { encodeQR } from 'qr';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { MediaRef } from '../api/contract';
import { useMedia } from '../api/hooks';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { calm, onDraw, Spring, SPRINGS } from '../motion/spring';
import { toneFor, type Tone } from '../theme/tokens';
import { Block, type Press } from './Block';
import { copy } from './copy';
import { Count } from './Count';
import { Icon, type IconName } from './icons';
import { pinPath } from './okno/shape';
import { Text } from './Text';
import { Word } from './Word';

/* ───────────────────────────────────────────────────────────── bars ── */

export interface Bar {
  id: string;
  /** Under the bar: "pn". */
  name: string;
  value: number;
  /** For a screen reader and the opened bar: "poniedziałek, 48 stuknięć". */
  label?: string;
}
export interface BarsProps {
  bars: readonly Bar[];
  label: string;
  /** Which one is open. Without `onSelect` the bars only show. */
  value?: string | null;
  onSelect?(id: string): void;
  tone?: Tone;
  activeTone?: Tone;
  height?: number;
  format?(value: number): string;
}

/** Rounded bars. The touched one takes the accent and shows its number. */
export function Bars({ bars, label, value = null, onSelect, height = 132, format = String }: BarsProps) {
  const most = Math.max(1, ...bars.map((bar) => bar.value));
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const at = bars.findIndex((bar) => bar.id === value);
    const next = bars[Math.min(bars.length - 1, Math.max(0, at + by))];
    if (!by || !next || !onSelect) return;
    event.preventDefault();
    onSelect(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-option="${CSS.escape(next.id)}"]`)?.focus();
  };
  return (
    <div className="k-bars" role="group" aria-label={label} onKeyDown={keys} style={{ height: Math.min(height, 180) }} data-many={bars.length > 10 || undefined}>
      {bars.map((bar, i) => {
        const on = bar.id === value;
        const inside = (
          <>
            <span className="k-bar-value" aria-hidden="true">{on || (!onSelect && bars.length <= 8) ? format(bar.value) : ''}</span>
            <span className="k-bar-room"><i style={{ height: `${Math.max(4, (bar.value / most) * 100).toFixed(1)}%`, animationDelay: `${i * 0.04}s` }} /></span>
            <span className="k-bar-name">{bar.name}</span>
          </>
        );
        const props = { className: 'k-bar', 'data-option': bar.id, 'data-on': on || undefined, 'aria-label': bar.label ?? `${bar.name}: ${format(bar.value)}` };
        return onSelect ? (
          <button
            key={bar.id}
            type="button"
            {...props}
            data-press=""
            aria-pressed={on}
            onClick={() => {
              if (on) return;
              feel('zatrzask');
              onSelect(bar.id);
            }}
          >
            {inside}
          </button>
        ) : (
          <span key={bar.id} {...props} role="img">{inside}</span>
        );
      })}
    </div>
  );
}

export interface StatProps {
  /** What is counted: "Wizyty". */
  name: string;
  value: number | string;
  /** Under the number, in the accent: "+3 w tym tygodniu". */
  note?: ReactNode;
  icon?: IconName;
  onPress?(press: Press): void;
  label?: string;
}

/** A number on a small card. Two or three stand in a `Line`. */
export function Stat({ name, value, note, icon, onPress, label }: StatProps) {
  return (
    <Block pad="14px 16px" className="k-stat" {...(onPress && { onPress })} {...(label && { label })}>
      <span className="k-eyebrow">{icon ? <Icon name={icon} size={13} weight={2} /> : null}{name}</span>
      {typeof value === 'number' ? <Count value={value} /> : <Word>{value}</Word>}
      {note ? <span className="k-stat-note">{note}</span> : null}
    </Block>
  );
}

/* ─────────────────────────────────────────────────────────── a code ── */

/** Quiet zone in modules: without it cameras do not see the edge. */
const QUIET = 4;

export interface QrProps {
  /** What the camera reads. */
  value: string;
  size?: number;
  label?: string;
}

/** Always black on white, in every theme: inverted codes are not read by some phones. */
export function Qr({ value, size = 220, label }: QrProps) {
  const t = useT(copy);
  const { path, side } = useMemo(() => {
    const rows = encodeQR(value, 'raw', { ecc: 'medium', border: QUIET });
    let d = '';
    // One rectangle per run of dark modules: thin lines between squares confuse a scanner.
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        const from = x;
        while (row[x + 1]) x++;
        d += `M${from} ${y}h${x - from + 1}v1h${from - x - 1}z`;
      }
    });
    return { path: d, side: rows.length };
  }, [value]);
  return (
    <svg className="k-qr" role="img" aria-label={label ?? t('qr')} width={size} height={size} viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges">
      <path d={path} />
    </svg>
  );
}

/* ────────────────────────────────────────────────────────── a stamp ── */

export interface StampProps {
  /** Name of the place. */
  children: string;
  /** Second line: a date. */
  date?: string;
  tone?: Tone;
  size?: number;
  /** Is being put right now: comes down on the page. Otherwise it is simply there. */
  hit?: boolean;
  turn?: number;
}

/** A trace of a visit. */
export function Stamp({ children, date, tone = 'action', size = 120, hit = false, turn = -9 }: StampProps) {
  const el = useRef<HTMLDivElement>(null);
  const [fall] = useState(() => new Spring(hit && !calm() ? 0 : 1, SPRINGS.pop));
  useLayoutEffect(() => {
    if (fall.p === 1) return;
    let landed = false;
    const draw = () => {
      if (!el.current) return;
      const p = fall.p;
      el.current.style.transform = `rotate(${turn}deg) scale(${(1 + (1 - p) * 1.5).toFixed(3)})`;
      el.current.style.opacity = String(Math.min(1, p * 3));
      if (!landed && p > 0.97) {
        landed = true;
        feel('stempel');
      }
    };
    const off = onDraw(draw);
    // Before the first paint too: it must not lie there for a frame and then fall.
    draw();
    fall.to(1);
    return () => {
      off();
      fall.stop();
    };
  }, [fall, turn]);
  return (
    <div ref={el} className="k-stamp" data-tone={tone} style={{ width: size, height: size, transform: `rotate(${turn}deg)` }}>
      <Word align="middle" maxSize={size * Math.min(0.2, 1.1 / Math.max(4, ...children.split(/\s+/).map((word) => word.length)))}>{children}</Word>
      {date ? <Text kind="note" align="middle">{date}</Text> : null}
    </div>
  );
}

/* ───────────────────────────────────────────────────────── a person ── */

export interface PersonProps {
  name: string;
  /** The colour comes from here, so that it does not change with the name. */
  id?: string;
  avatar?: MediaRef | null;
  tone?: Tone;
  size?: number;
  /** The name is written next to it: say nothing twice. */
  silent?: boolean;
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => /^[\p{L}\p{N}]/u.test(word));
  const first = [...(words[0] ?? '?')][0] ?? '?';
  const last = words.length > 1 ? ([...(words.at(-1) ?? '')][0] ?? '') : '';
  return (first + last).toLocaleUpperCase('pl');
}

/** A circle with a face or with initials. */
export function Person({ name, id, avatar, tone, size = 44, silent = false }: PersonProps) {
  const { url, error } = useMedia(avatar);
  return (
    <span className="k-person" data-tone={tone ?? toneFor(id ?? name)} style={{ width: size, height: size, fontSize: size * 0.36 }} {...(silent ? { 'aria-hidden': true } : { role: 'img', 'aria-label': name })}>
      {url && !error ? <img src={url} alt="" decoding="async" draggable={false} /> : <b aria-hidden="true">{initials(name)}</b>}
    </span>
  );
}

/* ─────────────────────────────────────────────────────── waiting ── */

/** Answers from the phone and most of the network come sooner. */
const LATE_MS = 180;

export interface WaitProps {
  /** Shares of the blocks that will come, so nothing jumps when they do: [1, 1.9, 0.4]. Rows of a list: a number. */
  blocks?: readonly (number | readonly number[])[];
  rows?: number;
  tone?: Tone;
  height?: number;
}

/** Quiet fields in the place of what will come. A fast answer shows none of them, and they never move. */
export function Wait({ blocks = [1.6, 1, 0.5], rows, height }: WaitProps) {
  const t = useT(copy);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), LATE_MS);
    return () => clearTimeout(timer);
  }, []);
  const high = (share: number) => Math.round(Math.max(56, Math.min(190, 92 * share)));
  return (
    <div className="k-wait" role="status" aria-label={t('loading')} data-late={late || undefined} style={height ? { minHeight: height } : undefined}>
      {rows
        ? Array.from({ length: rows }, (_, i) => <span key={i} className="k-wait-row"><i style={{ clipPath: `path('${pinPath(68)}')` }} /><span><b /><b /></span></span>)
        : blocks.map((block, i) =>
            typeof block === 'number' ? (
              <span key={i} className="k-wait-one" style={{ height: high(block) }} />
            ) : (
              <span key={i} className="k-wait-line">{block.map((share, j) => <span key={j} className="k-wait-one" style={{ height: 92, flexGrow: share }} />)}</span>
            ),
          )}
    </div>
  );
}
