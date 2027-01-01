/**
 * What the screens of the firm share: the sun at the top with the one big number, white paper under it with the point of the
 * pin cut into its edge, fields of colour with a figure, and columns made of dots, where a dot is one scan.
 */
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type Ref } from 'react';
import { defineCopy, useLocale, useT } from '../../i18n/core';
import { Count, feel, Icon, PinShape, pressOf, Screen, type IconName, type Press } from '../../kit';
import { sheets } from '../../shell/app';
import type { RouteName } from '../../shell/routes';
import { barwa, type Barwa } from '../../theme';
import { helpOf, helpWaits } from '../silnik/guide';
import { Plate } from './Plate';
import './sun.css';

const copy = defineCopy({
  pl: { help: 'Jak to działa', dotOf: '1 kropka = {what}' },
  en: { help: 'How it works', dotOf: '1 dot = {what}' },
  it: { help: 'Come funziona', dotOf: '1 punto = {what}' },
});

/** The colours of the figures. The same thing has the same colour on every screen of the firm. */
export const HUE = { scans: 92, coupons: 355, guests: 210, bookings: 300, points: 37, reviews: 330, stories: 262, events: 14 } as const;

export interface SunProps {
  /** The colour of the top. By itself the sun of the firm. */
  hue?: Barwa;
  /** The name of the screen: words, or a button with the name of the place. */
  name: ReactNode;
  /** Beside the name, before the face in the corner. */
  tools?: ReactNode;
  /** Whose „?” stands beside the name. */
  help?: RouteName;
  onClose?(): void;
  /** What lies on the sun. */
  top?: ReactNode;
  /** What lies on the paper. */
  children?: ReactNode;
  footer?: ReactNode;
  scrollRef?: Ref<HTMLDivElement>;
  className?: string;
  /** The venue and its plan stay at the top of every screen of the firm. `still` = here they lead nowhere, `false` = there is no venue yet. */
  plate?: boolean | 'still';
  /** The name of the screen only for a screen reader: something bigger says it already. */
  quiet?: boolean;
  /** Something that lies under the whole screen, such as a colour that pours over it. */
  behind?: ReactNode;
}

/**
 * On top of a screen of the firm stand the venue and its plan (`Plate`) and never go away; the name of the screen scrolls with the page.
 * Without a plate (the panel of TAPI, a venue that is not in yet) a tab has its name in the page, an opened screen in the head of the kit.
 */
export function Sun({ hue = 'biz', name, tools, help, onClose, top, children, footer, scrollRef, className, plate = hue !== 'admin', quiet, behind }: SunProps) {
  const row = (
    <>
      {typeof name === 'string' ? <h1 className={quiet ? 'su-said' : undefined}>{name}</h1> : name}
      {tools}
      {help ? <Help screen={help} /> : null}
    </>
  );
  if (plate) {
    return (
      <div className={`su ${className ?? ''}`} data-plate="" {...barwa(hue)}>
        {behind}
        <Screen ground="full" scroll left={<Plate still={plate === 'still'} />} {...(onClose && { onClose })} {...(scrollRef && { scrollRef })} {...(footer !== undefined && { footer })}>
          <div className="su-top">
            <i className="su-veil" aria-hidden="true" />
            <header className="su-name" data-quiet={quiet || undefined}>{row}</header>
            {top}
          </div>
          {children ? <div className="su-paper"><i className="su-veil" aria-hidden="true" />{children}</div> : null}
        </Screen>
      </div>
    );
  }
  return (
    <div className={`su ${className ?? ''}`} {...barwa(hue)}>
      <Screen ground="full" scroll {...(onClose && { onClose, left: <span className="su-name">{row}</span> })} {...(scrollRef && { scrollRef })} {...(footer !== undefined && { footer })}>
        <div className="su-top">
          {onClose ? null : <><i className="su-veil" data-clock="" aria-hidden="true" /><header className="su-name">{row}</header><i className="su-veil" aria-hidden="true" /></>}
          {top}
        </div>
        {children ? <div className="su-paper">{onClose ? null : <i className="su-veil" aria-hidden="true" />}{children}</div> : null}
      </Screen>
    </div>
  );
}

/** „?”: a few sentences about this screen. A dot on it until it has been read once. */
export function Help({ screen }: { screen: RouteName }) {
  const t = useT(copy);
  const locale = useLocale();
  const [waits, setWaits] = useState(() => helpWaits(screen));
  if (!helpOf(screen, locale)) return null;
  return (
    <button type="button" className="su-help" data-press="" data-waits={waits || undefined} aria-label={t('help')} onPointerDown={() => feel('dotyk')} onClick={() => (setWaits(false), sheets.open('biz-help', { screen }))}>?</button>
  );
}

/** A small white key on the sun: a sign with its word. `label` says it in full. */
export function Key({ icon, word, label, onPress }: { icon: IconName; word: string; label?: string; onPress(press: Press): void }) {
  return <button type="button" className="su-help su-key" data-press="" aria-label={label} onPointerDown={() => feel('dotyk')} onClick={(event) => onPress(pressOf(event, event.currentTarget))}><Icon name={icon} size={19} weight={2.2} /><small>{word}</small></button>;
}

export function Part({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="su-part" aria-label={title}>
      <div className="su-head"><h2>{title}</h2>{aside ? <span>{aside}</span> : null}</div>
      {children}
    </section>
  );
}

/** One number half the screen high. It gets smaller only when it has more digits. */
export function Big({ value, unit, note, share = 1, label, format }: { value: number; unit: string; note?: ReactNode; share?: number; label?: string; format?(value: number): string }) {
  const signs = Math.max(2, String(Math.round(value)).length);
  return (
    <div className="su-big" style={{ '--signs': signs, '--share': share } as CSSProperties}>
      <Count value={value} {...(format && { format })} label={label ?? `${value} ${unit}`} />
      <b aria-hidden="true">{unit}</b>
      {note ? <span className="su-note">{note}</span> : null}
    </div>
  );
}

/** A field of colour with one figure. `wide` takes the whole row, `tall` two of them. */
export function Tile({ hue, value, name, note, wide, tall, icon, label, morph, onPress }: { hue: Barwa; value: string | number; name: string; note?: ReactNode; wide?: boolean; tall?: boolean; icon?: IconName; label?: string; morph?: string; onPress?(press: Press): void }) {
  const text = String(value);
  const inside = (
    <>
      <b className="su-tile-big" data-long={text.length > 3 || undefined} data-three={text.length === 3 || undefined}>{typeof value === 'number' ? <Count value={value} /> : value}</b>
      <span className="su-tile-name">{name}{note ? <small>{note}</small> : null}</span>
      {icon ? <span className="su-tile-pin" aria-hidden="true"><PinShape size={40} /><Icon name={icon} size={19} weight={2.2} /></span> : null}
    </>
  );
  const props = { className: 'su-tile', 'data-wide': wide || undefined, 'data-tall': tall || undefined, 'data-morph': morph, ...barwa(hue) };
  return onPress
    ? <button type="button" {...props} data-press="" aria-label={label ?? `${name}: ${text}`} onPointerDown={() => feel('dotyk')} onClick={(event) => onPress(pressOf(event, event.currentTarget, morph))}>{inside}</button>
    : <div {...props} role="img" aria-label={label ?? `${name}: ${text}`}>{inside}</div>;
}
export const Tiles = ({ children }: { children: ReactNode }) => <div className="su-tiles">{children}</div>;

/** One matter with a pin at the left and an arrow: it leads to where it is done. */
export function Way({ icon, hue, sub, end, onPress, children, label, morph, card = false }: { icon: IconName; hue?: Barwa; sub?: ReactNode; end?: ReactNode; onPress(press: Press): void; children: string; label?: string; morph?: string; card?: boolean }) {
  return (
    <button type="button" className="su-way" data-card={card || undefined} data-press="" data-morph={morph} aria-label={label} {...(hue !== undefined && barwa(hue))} onPointerDown={() => feel('dotyk')} onClick={(event) => onPress(pressOf(event, event.currentTarget, morph))}>
      <span className="su-way-pin" aria-hidden="true"><PinShape size={46} /><Icon name={icon} size={21} weight={2.1} /></span>
      <span className="su-way-main"><b>{children}</b>{sub ? <small>{sub}</small> : null}</span>
      {end !== undefined ? <span className="su-way-end">{end}</span> : <Icon name="next" size={19} weight={2.3} />}
    </button>
  );
}

export interface DotCol {
  id: string;
  /** Under the column. Empty = nothing is written there. */
  name: string;
  value: number;
  /** Those that nobody has answered yet: empty dots on top of the full ones. */
  waits?: number;
  /** The whole sentence: „10:00, 3 skany”. */
  label: string;
  /** The hour or the day it is now: a ring round its name. */
  now?: boolean;
}
const STEPS = [1, 2, 3, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000];
/** How many things one dot stands for, so that the highest column still fits. */
export const perDot = (most: number, rows: number): number => STEPS.find((step) => most / step <= rows) ?? Math.ceil(most / rows);
const W = 22;
const STEP = 19;

/** Columns of dots, the lowest of each a pin. The finger goes along them and each one says its number. */
export function Dots({ cols, label, value, onSelect, rows = 6, idle, of }: { cols: readonly DotCol[]; label: string; value: string | null; onSelect(id: string | null): void; rows?: number; idle?: ReactNode; /** „3 skany”, for the legend when a dot is more than one. */ of?(count: number): string }) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const was = useRef<string | null>(null);
  const per = perDot(Math.max(...cols.map(({ value: sure, waits = 0 }) => sure + waits), 1), rows);
  const dotsOf = (count = 0) => (count ? Math.max(1, Math.round(count / per)) : 0);
  const high = Math.max(2, ...cols.map((one) => dotsOf(one.value) + dotsOf(one.waits)));
  const height = W + 1 + (high - 1) * STEP;
  const picked = cols.find(({ id }) => id === value);
  const every = Math.ceil(cols.length / 12);
  const under = (event: PointerEvent) => {
    const el = box.current;
    if (!el) return;
    const { left, width } = el.getBoundingClientRect();
    const next = cols[Math.max(0, Math.min(cols.length - 1, Math.floor(((event.clientX - left) / width) * cols.length)))];
    if (!next || next.id === value) return;
    feel(next.value ? 'przeskok' : 'szept');
    onSelect(next.id);
  };
  return (
    <div className="su-dots" data-many={cols.length > 14 || undefined}>
      <p className="su-dots-say" role="status">
        {picked ? <b key={picked.id}>{picked.label}</b> : idle}
        {per > 1 && of && !picked ? <small>{t('dotOf', { what: of(per) })}</small> : null}
      </p>
      <div
        ref={box}
        className="su-cols"
        role="radiogroup"
        aria-label={label}
        data-own-drag=""
        data-picked={picked ? '' : undefined}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          was.current = value;
          under(event);
        }}
        onPointerMove={(event) => {
          if (!event.buttons) return;
          if (Math.abs(event.movementX) > 1 && value !== was.current) was.current = null;
          under(event);
        }}
        // One more touch of the open one closes it.
        onPointerUp={() => { if (was.current !== null && was.current === value) onSelect(null); }}
      >
        {cols.map((one, i) => {
          const full = dotsOf(one.value);
          const dots = full + dotsOf(one.waits);
          return (
            <button key={one.id} type="button" role="radio" aria-checked={one.id === value} aria-label={one.label} data-now={one.now || undefined} style={{ '--c': i } as CSSProperties}
              onClick={(event) => { if (event.detail === 0) (feel('przeskok'), onSelect(one.id)); }}>
              <svg viewBox={`0 0 ${W} ${height}`} aria-hidden="true">
                {dots ? <path d={PIN_AT(height)} className="su-dot" data-waits={!full || undefined} /> : <circle cx={W / 2} cy={height - 4} r={2.6} className="su-none" />}
                {Array.from({ length: Math.max(0, dots - 1) }, (_, n) => <circle key={n} cx={W / 2} cy={height - 12 - (n + 1) * STEP} r={n + 1 < full ? W / 2 - 0.4 : W / 2 - 1.6} className="su-dot" data-waits={n + 1 >= full || undefined} style={{ '--d': n + 1 } as CSSProperties} />)}
              </svg>
              <small>{(cols.length - 1 - i) % every === 0 ? one.name : '\u00a0'}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
/** The pin of the logo, 22 wide, standing on the line `bottom`. */
const PIN_AT = (bottom: number) => {
  const y = bottom - 23;
  return `M11 ${y}C17.1 ${y} 22 ${y + 4.9} 22 ${y + 11}C22 ${y + 15.5} 18.2 ${y + 18.6} 11 ${bottom}C3.8 ${y + 18.6} 0 ${y + 15.5} 0 ${y + 11}C0 ${y + 4.9} 4.9 ${y} 11 ${y}Z`;
};
