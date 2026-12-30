/** Things that only show: bars, a code, a stamp, a person. */
import { encodeQR } from 'qr';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { MediaRef } from '../api/contract';
import { useMedia } from '../api/hooks';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { calm, onDraw, Spring } from '../motion/spring';
import { toneFor, type Tone } from '../theme/tokens';
import { Block } from './Block';
import { copy } from './copy';
import { Line } from './Stack';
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

/** Bars made of blocks. The touched one swells and shows its number, the others give way. */
export function Bars({ bars, label, value = null, onSelect, tone = 'tint', activeTone = 'flip', height = 220, format = String }: BarsProps) {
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
    <Line height={height} role="group" aria-label={label} onKeyDown={keys} className="k-bars">
      {bars.map((bar) => {
        const on = bar.id === value;
        const share = bar.value / most;
        return (
          <Block
            key={bar.id}
            tone={on ? activeTone : tone}
            grow={on ? 2.4 : 1}
            tempo="choose"
            radius={bars.length > 10 ? 8 : 18}
            pad={0}
            className="k-bar"
            data={{ 'data-option': bar.id }}
            label={bar.label ?? `${bar.name}: ${format(bar.value)}`}
            style={{ height: `max(44px, ${(share * 100).toFixed(1)}%)` }}
            {...(onSelect && {
              pressed: on,
              onPress: () => {
                if (on) return;
                feel('zatrzask');
                onSelect(bar.id);
              },
            })}
          >
            <div className="k-bar-in">
              {on ? <Word height={34} align="middle" lines={1} max={110}>{format(bar.value)}</Word> : null}
              <Text kind="note" align="middle">{bar.name}</Text>
            </div>
          </Block>
        );
      })}
    </Line>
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
  const [fall] = useState(() => new Spring(hit && !calm() ? 0 : 1, { k: 420, c: 22 }));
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
      <Word align="middle" valign={date ? 'bottom' : 'middle'} grow={date ? 1.5 : 1}>{children}</Word>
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
  const words = name.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  const first = [...(words[0] ?? '?')][0] ?? '?';
  const last = words.length > 1 ? ([...(words.at(-1) ?? '')][0] ?? '') : '';
  return (first + last).toLocaleUpperCase('pl');
}

/** A circle with a face or with initials. */
export function Person({ name, id, avatar, tone, size = 44, silent = false }: PersonProps) {
  const { url, error } = useMedia(avatar);
  return (
    <span className="k-person" data-tone={tone ?? toneFor(id ?? name)} style={{ width: size, height: size, fontSize: size * 0.42 }} {...(silent ? { 'aria-hidden': true } : { role: 'img', 'aria-label': name })}>
      {url && !error ? <img src={url} alt="" decoding="async" draggable={false} /> : <b aria-hidden="true">{initials(name)}</b>}
    </span>
  );
}

/* ─────────────────────────────────────────────────────── waiting ── */

export interface WaitProps {
  /** Shares of the blocks that will come, so nothing jumps when they do: [1, 1.9, 0.4]. Rows of a list: a number. */
  blocks?: readonly (number | readonly number[])[];
  rows?: number;
  tone?: Tone;
  height?: number;
}

/** Blocks that breathe while the real ones are on their way. Shows up only after a moment: fast answers never blink. */
export function Wait({ blocks = [1.6, 1, 0.5], rows, tone = 'block', height }: WaitProps) {
  const t = useT(copy);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 180);
    return () => clearTimeout(timer);
  }, []);
  const style = (i: number, grow: number): CSSProperties => ({ flexGrow: grow, animationDelay: `${-1.1 + i * 0.16}s` });
  return (
    <div className="k-wait" role="status" aria-label={t('loading')} data-late={late || undefined} style={height ? { flex: 'none', height } : undefined}>
      {rows
        ? Array.from({ length: rows }, (_, i) => <span key={i} className="k-wait-row" data-tone={tone} style={{ animationDelay: `${-1.1 + i * 0.12}s` }} />)
        : blocks.map((block, i) =>
            typeof block === 'number' ? (
              <span key={i} data-tone={tone} style={style(i, block)} />
            ) : (
              <span key={i} className="k-wait-line" style={{ flexGrow: 1 }}>{block.map((share, j) => <span key={j} data-tone={tone} style={style(i + j, share)} />)}</span>
            ),
          )}
    </div>
  );
}
