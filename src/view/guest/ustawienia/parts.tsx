/** Small shared pieces of „Profil”, „Ustawienia” and „Powiadomienia”. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { data, describeError, useSession, type ApiError } from '../../api';
import type { GateReason } from '../../shell/sheets';
import { gate } from '../../shell/app';
import { useT } from '../../i18n/core';
import { Block, Button, feel, Icon, Line, say, Screen, Stack, Text, Word, type IconName, type Press, type ScreenProps, type Tone } from '../../kit';
import { pressOf } from '../../kit/press';
import { look, onTheme, type Accent } from '../../theme';
import { copy } from './copy';
import './ustawienia.css';

/** The accent of another meaning inside a screen: a door to another world, something that cannot be undone. */
export function useInk(accent: Accent) {
  const now = useSyncExternalStore(onTheme, look);
  return { 'data-world': 'guest', 'data-accent': accent, 'data-theme': now } as const;
}

/** A white card with a line of small capitals over it. The rows inside are divided by hairlines. */
export function Group({ title, aside, note, children }: { title?: string; aside?: ReactNode; /** One quiet sentence under the card. */ note?: ReactNode; children: ReactNode }) {
  return (
    <section className="u-group">
      {title ? <div className="u-group-head"><h2 className="k-eyebrow">{title}</h2>{aside}</div> : null}
      <div className="u-card">{children}</div>
      {note ? <p className="u-note">{note}</p> : null}
    </section>
  );
}

export interface RowProps {
  children: string;
  sub?: ReactNode;
  /** What is chosen now, in the accent. */
  value?: string;
  icon?: IconName;
  /** The colour of the square, for a door to another world. */
  ink?: Accent;
  /** Something new waits behind it. */
  dot?: boolean;
  label?: string;
  onPress(press: Press): void;
}

/** One line that leads further. */
export function Row({ children, sub, value, icon, ink, dot, label, onPress }: RowProps) {
  const own = useInk(ink ?? 'las');
  return (
    <button type="button" className="u-row" data-press="" aria-label={label} onClick={(event) => {
      feel('dotyk');
      onPress(pressOf(event, event.currentTarget));
    }}>
      {icon ? <span className="k-square" {...(ink && own)}><Icon name={icon} size={17} /></span> : null}
      <span className="u-row-main"><b>{children}</b>{sub ? <small>{sub}</small> : null}</span>
      {dot ? <i className="u-dot" /> : null}
      {value ? <span className="u-row-value">{value}</span> : null}
      <Icon name="next" size={15} weight={2} className="u-row-next" />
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

const onResize = (listener: () => void) => {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};
/** 1.3 = the phone shows letters a third bigger than usual. What holds text by height grows with it. */
export const lettering = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
const heightNow = () => window.innerHeight / lettering();

/** Blocks that share the height of the phone. On one shorter than `min` they keep their size and the screen scrolls. */
export function Room({ min = 0, children, ...screen }: Omit<ScreenProps, 'scroll'> & { min?: number }) {
  const tight = useSyncExternalStore(onResize, () => heightNow() < min);
  const chrome = screen.onClose ? 130 : 210;
  return (
    <Screen {...screen} scroll={tight}>
      <Stack {...(tight && { height: Math.round((min - chrome) * lettering()) })}>{children}</Stack>
    </Screen>
  );
}

export interface FlipProps {
  /** One word, as big as the block. */
  name: string;
  /** For a screen reader, when the word alone does not say what is switched. */
  label?: string;
  value: boolean;
  onChange(value: boolean): void;
  /** What it means as it is now. */
  children?: string;
  tone?: Tone;
  grow?: number;
  height?: number;
  disabled?: boolean;
}

/** A switch as big as a block: what is on takes the room, what is off gives it back. */
export function Flip({ name, label, value, onChange, children, tone = 'active', grow = 1, height, disabled = false }: FlipProps) {
  const t = useT(copy);
  return (
    <Block
      role="switch"
      checked={value}
      label={[label ?? name, children].filter(Boolean).join('. ')}
      tone={value ? tone : 'block'}
      grow={value ? grow * 1.45 : grow}
      tempo="choose"
      pad="14px 20px 16px"
      disabled={disabled}
      {...(height !== undefined && { height })}
      onPress={() => onChange(!value)}
    >
      <Word valign="middle" maxSize={value ? 110 : 64} max={value ? 130 : 100}>{name}</Word>
      <Line grow={0} style={{ alignItems: 'end', gap: 16, marginTop: 6 }}>
        <Text kind="note" style={{ flex: 1, minWidth: 0 }}>{children}</Text>
        <Text kind="small" style={{ flex: 'none' }}>{value ? t('on') : t('off')}</Text>
      </Line>
    </Block>
  );
}

/** What the account may do now: `terms` = not finished or the terms are new, `blocked` = only its data and leaving. */
export function useStanding(): 'unknown' | 'stranger' | 'terms' | 'blocked' | 'ready' {
  const session = useSession();
  if (!session) return 'unknown';
  const { me } = session;
  return !me ? 'stranger' : me.blocked ? 'blocked' : me.termsAccepted ? 'ready' : 'terms';
}

/** The way in for somebody who is not ready: to sign in, or to finish the account. */
export function Enter({ reason = 'account', grow }: { reason?: GateReason; grow?: number }) {
  const t = useT(copy);
  const standing = useStanding();
  return <Button {...(grow && { grow })} tone="active" onPress={() => void gate.ask(reason)}>{standing === 'terms' ? t('finish') : t('signIn')}</Button>;
}
