/** Parts of the owner's business screens that the kit does not have, for every screen of the panel. */
import { Children, type KeyboardEvent, type ReactNode } from 'react';
import { Big, Sun, type SunProps } from '../biz/dzis/Sun';
import { Count, feel, Hold, Icon, Screen, Wait, type HoldProps, type IconName, type Press, type ScreenProps } from '../kit';
import { pressOf } from '../kit/press';
import { barwa } from '../theme';
import './parts.css';

/** Every screen of the panel: cobalt from edge to edge with one big thing on it, and dense white paper with the notch of the pin under it. */
export const Desk = ({ className, ...props }: Omit<SunProps, 'hue' | 'help'>) => <Sun hue="admin" {...props} className={`ap ${className ?? ''}`} />;

/** An opened screen: its first child, the title, lies on the cobalt, everything after it on the paper. */
export function Page({ children, ...props }: Omit<ScreenProps, 'ground'>) {
  const [head, ...rest] = Children.toArray(children);
  return (
    <div className="su ap" {...barwa('admin')}>
      <Screen {...props} ground="full" scroll>
        <div className="su-top">{head}</div>
        {rest.length ? <div className="su-paper">{rest}</div> : null}
      </Screen>
    </div>
  );
}

/** The giant number of a tab, `undefined` = still on its way: nothing is said before it is known. */
export const Figure = ({ value, ...props }: Omit<Parameters<typeof Big>[0], 'value'> & { value: number | undefined }) =>
  value === undefined ? <div className="su-big"><Wait blocks={[1.4]} /></div> : <Big value={value} share={0.52} {...props} />;

/** A figure (`undefined` = still on its way) or a sign, its name, and where it leads. */
export type GlanceLine = readonly [value: number | undefined | { icon: IconName }, name: string, go: (press: Press) => void];
export function Glance({ label, lines }: { label: string; lines: readonly GlanceLine[] }) {
  return (
    <nav className="ap-glance" aria-label={label}>
      {lines.map(([value, name, go], i) => (
        <button key={i} type="button" data-press="" onPointerDown={() => feel('dotyk')} onClick={(event) => go(pressOf(event, event.currentTarget))}>
          <b>{value === undefined ? '·' : typeof value === 'number' ? <Count value={value} /> : <Icon name={value.icon} size={24} weight={2.4} />}</b><span>{name}</span><Icon name="next" size={16} weight={2.6} />
        </button>
      ))}
    </nav>
  );
}

/** The one card in the accent: an icon in a square, a title, a line, an arrow. At most one on a screen. */
export function Lead({ icon, title, sub, onPress, morph, label, look = 'acc' }: { icon: IconName; title: string; sub?: ReactNode; onPress(press: Press): void; morph?: string; label?: string; look?: 'acc' | 'paper' }) {
  return (
    <button type="button" className="ap-lead" data-look={look} data-press="" aria-label={label} {...(morph && { 'data-morph': morph })} onPointerDown={() => feel('ugiecie')} onClick={(event) => onPress(pressOf(event, event.currentTarget, morph))}>
      <span className="ap-lead-icon"><Icon name={icon} size={20} /></span>
      <span className="ap-lead-main"><b>{title}</b>{sub ? <small>{sub}</small> : null}</span>
      <Icon name="next" size={18} weight={2} />
    </button>
  );
}

/** A small spaced name over a group of a form or of a sheet. */
export function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="ap-group">
      <div className="ap-group-head"><p className="k-eyebrow">{title}</p>{aside}</div>
      {children}
    </div>
  );
}

export interface Tile<T extends string> {
  id: T;
  name: string;
  sub?: string;
  icon?: IconName;
}
/** Choices as white tiles, two in a row; the chosen one takes the accent. */
export function Tiles<T extends string>({ options, value, onChange, label, columns = 2 }: { options: readonly Tile<T>[]; value: NoInfer<T> | null; onChange(value: NoInfer<T>): void; label: string; columns?: 2 | 3 }) {
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    const next = options[(options.findIndex(({ id }) => id === value) + by + options.length) % options.length];
    if (!by || !next) return;
    event.preventDefault();
    onChange(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-option="${CSS.escape(next.id)}"]`)?.focus();
  };
  return (
    <div className="ap-tiles" role="radiogroup" aria-label={label} data-columns={columns} onKeyDown={walk}>
      {options.map(({ id, name, sub, icon }, i) => {
        const on = id === value;
        return (
          <button key={id} type="button" role="radio" data-press="" data-option={id} aria-checked={on} tabIndex={on || (value === null && i === 0) ? 0 : -1}
            onClick={() => {
              if (on) return;
              feel('zatrzask');
              onChange(id);
            }}>
            {icon ? <Icon name={icon} size={17} /> : null}
            <span>{name}{sub ? <small>{sub}</small> : null}</span>
          </button>
        );
      })}
    </div>
  );
}

/** What the other side will read, on the dark card of the owner's sheets. */
export function Seen({ title, icon = 'bell', name, children }: { title: string; icon?: IconName; name: string; children?: ReactNode }) {
  return (
    <div className="ap-seen">
      <p className="k-eyebrow">{title}</p>
      <div>
        <span className="ap-seen-icon"><Icon name={icon} size={20} /></span>
        <span className="ap-seen-main"><b>{name}</b>{children ? <small>{children}</small> : null}</span>
      </div>
    </div>
  );
}

/** A hold that looks like the main button: the verb, and what the hold does. */
export function HoldButton({ word, sub, ...hold }: Omit<HoldProps, 'children' | 'tone' | 'pad' | 'height'> & { word: string; sub: string }) {
  return <Hold {...hold} grow={1} pad="10px 20px"><span className="ap-hold"><b>{word}</b><small>{sub}</small></span></Hold>;
}

/** The head of a screen opened from another one. */
export const Title = ({ children, eyebrow, sub }: { children: string; eyebrow?: ReactNode; sub?: ReactNode }) => (
  <header className="ap-title"><h1 data-long={children.length > 22 || undefined}>{children}</h1>{eyebrow ? <p>{eyebrow}</p> : null}{sub ? <p>{sub}</p> : null}</header>
);

/** One quiet sentence between cards. */
export const Note = ({ children, alert }: { children: ReactNode; alert?: boolean }) => <p className="ap-note" role={alert ? 'alert' : undefined}>{children}</p>;
/** Something to know before going on, on a thin accent. */
export const Warn = ({ children, className, role }: { children: ReactNode; className?: string; role?: string }) => (
  <div className={`ap-warn ${className ?? ''}`} role={role}><Icon name="info" size={16} weight={2} /><span>{children}</span></div>
);
