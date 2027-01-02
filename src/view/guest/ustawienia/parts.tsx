/** Small shared pieces of „Profil”, „Ustawienia” and „Powiadomienia”. */
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { data, describeError, useSession, type ApiError } from '../../api';
import type { GateReason } from '../../shell/sheets';
import { gate } from '../../shell/app';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, pinPath, pressOf, say, SwitchRow, type IconName, type Press } from '../../kit';
import { barwa, type Barwa } from '../../theme';
import { askCopy } from './askCopy';
import './ustawienia.css';

const PIN = { clipPath: `path('${pinPath(42)}')` };
/** What cannot be undone, and what is about to go. */
export const DANGER = 24;

/** Rows straight on the ground under a big word, or, with a `hue`, a block of that colour. */
export function Group({ title, aside, note, hue, part, children }: { title?: string; aside?: ReactNode; /** One quiet sentence under the rows. */ note?: ReactNode; hue?: Barwa; /** The name the search calls it by. */ part?: Part; children: ReactNode }) {
  return (
    <section className="u-group" data-part={part} {...(hue !== undefined && { 'data-block': '', ...barwa(hue) })}>
      {title ? <div className="u-group-head"><h2>{title}</h2>{aside}</div> : null}
      {children}
      {note ? <p className="u-note">{note}</p> : null}
    </section>
  );
}

export type Part = 'looks' | 'language' | 'notify' | 'privacy' | 'feel' | 'help';

/** A switch whose sign comes alive when it is turned on: the bell swings, the phone shakes, the sound spreads. */
export const Live = ({ move, ...row }: ComponentProps<typeof SwitchRow> & { move: 'swing' | 'shake' | 'spread' | 'hop' | 'turn' }) => (
  <div className="u-live" data-move={move}><SwitchRow {...row} /></div>
);

/** The sign of a row: an icon in a pin of its own colour. */
export const Pinned = ({ icon, hue }: { icon: IconName; hue: Barwa }) => (
  <span className="u-pin" aria-hidden="true" {...barwa(hue)} style={PIN}><Icon name={icon} size={20} weight={2.2} /></span>
);

export interface RowProps {
  children: string;
  sub?: ReactNode;
  /** What is chosen now. */
  value?: string;
  icon?: IconName;
  /** The colour of its pin. */
  hue?: Barwa;
  /** Something else at the left: a logo, a face. */
  start?: ReactNode;
  /** Something new waits behind it. */
  dot?: boolean;
  label?: string;
  onPress(press: Press): void;
}

/** One line that leads further. */
export function Row({ children, sub, value, icon, hue = 172, start, dot, label, onPress }: RowProps) {
  return (
    <button type="button" className="u-row" data-press="" aria-label={label} onClick={(event) => {
      feel('dotyk');
      onPress(pressOf(event, event.currentTarget));
    }}>
      {start ?? (icon ? <Pinned icon={icon} hue={hue} /> : null)}
      <span className="u-row-main"><b>{children}</b>{sub ? <small>{sub}</small> : null}</span>
      {dot ? <i className="u-dot" {...barwa(37)} /> : null}
      {value ? <span className="u-row-value">{value}</span> : null}
      <Icon name="next" size={18} weight={2.4} className="u-row-next" />
    </button>
  );
}

/** A refused write in one sentence. `null` = the person closed the sign-in sheet: say nothing. */
export function sayWhy(error: ApiError | null): void {
  if (!error) return;
  const { title, body } = describeError(error, undefined, data.serverNow());
  say(`${title}. ${body}`.replace(/([.?!])\. /, '$1 '), { urgent: true });
}

/**
 * Fast fingers on a switch: the last wish is on the screen at once, the writes go one after another and only the
 * newest one is worth sending. When it is refused, the truth comes back.
 */
export function useWish<T>(truth: T, send: (value: T) => Promise<boolean>): [value: T, wishFor: (value: T) => void] {
  const [wish, setWish] = useState<{ value: T } | null>(null);
  const queue = useRef<{ next: { value: T } | null; busy: boolean }>({ next: null, busy: false });
  const latest = useRef({ truth, send });
  useEffect(() => {
    latest.current = { truth, send };
  });
  // Whatever the server says after the last write is the truth, also when it differs from the wish.
  const said = JSON.stringify(truth);
  useEffect(() => {
    if (!queue.current.busy) setWish(null);
  }, [said]);

  const wishFor = useCallback((value: T) => {
    const line = queue.current;
    setWish({ value });
    line.next = { value };
    if (line.busy) return;
    line.busy = true;
    void (async () => {
      let kept = true;
      while (line.next) {
        const { value: now } = line.next;
        line.next = null;
        kept = await latest.current.send(now);
        if (kept && !line.next && JSON.stringify(latest.current.truth) === JSON.stringify(now)) kept = false;
      }
      line.busy = false;
      if (!kept) setWish(null);
    })();
  }, []);
  return [wish ? wish.value : truth, wishFor];
}

/** What the account may do now: `terms` = not finished or the terms are new, `blocked` = only its data and leaving. */
export function useStanding(): 'unknown' | 'stranger' | 'terms' | 'blocked' | 'ready' {
  const session = useSession();
  if (!session) return 'unknown';
  const { me } = session;
  return !me ? 'stranger' : me.blocked ? 'blocked' : me.termsAccepted ? 'ready' : 'terms';
}

/** The way in for somebody who is not ready: to sign in, or to finish the account. */
export function Enter({ reason = 'account' }: { reason?: GateReason }) {
  const t = useT(askCopy);
  const standing = useStanding();
  return <Button arrow onPress={() => void gate.ask(reason)}>{standing === 'terms' ? t('finish') : t('signIn')}</Button>;
}
