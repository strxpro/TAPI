/** What every screen of the venue needs: which venue, who asks, what went wrong, the fields of a form, a photo. */
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { data, isApiError, useProblem, useQuery, type ApiError } from '../../api';
import type { BizVenue, Id, L10n, NewPhoto, UploadPurpose } from '../../api/contract';
import { getPhoto, open } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Line, Offline, Problem, TextButton, type Tone } from '../../kit';
import { calm } from '../../motion';
import { router, useBlock, useVenueId, worlds } from '../../shell/app';
import { copy } from './copy';
import { look, onTheme } from '../../theme';
import './common.css';

export const useWords = () => glossary[useLocale()];

export interface Biz {
  venueId: Id;
  venue: BizVenue | undefined;
  owner: boolean;
  zone: string;
  loading: boolean;
  error: ApiError | null;
  old: boolean;
  again(): void;
}
/** The venue the business world is about, and whether this person may change it. */
export function useBiz(): Biz {
  const venueId = useVenueId();
  const mine = useQuery('biz.venues.mine', {}, { enabled: venueId === null });
  useEffect(() => {
    if (mine.data) worlds.keepVenue(mine.data);
  }, [mine.data]);
  const venue = useQuery('biz.venue.get', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  const broken = venueId === null ? mine : venue;
  return {
    venueId: venueId ?? '',
    venue: venue.data,
    owner: venue.data?.role === 'owner',
    zone: venue.data?.timezone ?? 'Europe/Warsaw',
    loading: broken.status === 'loading',
    error: broken.status === 'error' ? broken.error : null,
    old: venue.status === 'ready' && venue.old,
    again: () => void broken.refetch(),
  };
}

/** A read that failed and has nothing to show. */
export function Trouble({ error, onAgain, height, tone }: { error: unknown; onAgain(): void; height?: number; tone?: Tone }) {
  const problem = useProblem(error);
  const size = { ...(height !== undefined && { height }), ...(tone && { tone }) };
  if (isApiError(error, 'offline')) return <Offline onAgain={onAgain} {...size} />;
  return <Problem {...(problem && { title: problem.title })} onAgain={onAgain} {...size}>{problem?.body}</Problem>;
}

/** A write that failed: what happened and what now, right above the button. Nothing that was typed is gone. */
export function Refused({ error, children }: { error: unknown; children?: ReactNode }) {
  const w = useWords();
  const problem = useProblem(error);
  const box = useRef<HTMLDivElement>(null);
  // In a long form this stands far from the button that was pressed: it comes to the eye, every time again.
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  }, [error]);
  if (!problem) return null;
  const plans = isApiError(error, 'limit') || (isApiError(error, 'not_allowed') && error.details.reason === 'plan');
  return (
    <div ref={box} className="b-refused k-rise" role="alert">
      <span className="k-square"><Icon name="warning" size={16} /></span>
      <div>
        <b>{problem.title}</b>
        {problem.body ? <p>{problem.body}</p> : null}
        {children}
        {plans && problem.button === 'seePlans' ? <TextButton onPress={() => router.push('biz.plan')}>{w.buttons.seePlans}</TextButton> : null}
      </div>
    </div>
  );
}

/** Asks once before unsaved work is left. `free()` first, when the screen closes by itself after saving. */
export function useLeave(entryKey: string, dirty: boolean) {
  const [asking, setAsking] = useState(false);
  const free = useRef(false);
  const ask = useCallback(() => {
    if (free.current) return false;
    feel('opor');
    setAsking(true);
    return true;
  }, []);
  useBlock(entryKey, dirty, ask);
  return {
    asking: asking && dirty,
    stay: () => setAsking(false),
    go: () => {
      free.current = true;
      router.back();
    },
  };
}
/** With `onStay` where nothing can be saved half-done: then the second way is to go on with it. */
export function LeaveAsk({ onDrop, onSave, onStay, busy = false }: { onDrop(): void; onSave?(): void; onStay?(): void; busy?: boolean }) {
  const t = useT(copy);
  return (
    <div className="b-leave k-rise" role="group" aria-label={t(onSave ? 'unsaved' : 'leave')}>
      <h2>{t(onSave ? 'unsaved' : 'leave')}</h2>
      <Line>
        <Button look="quiet" disabled={busy} onPress={onDrop}>{t('drop')}</Button>
        <Button busy={busy} onPress={() => (onSave ?? onStay)?.()}>{t(onSave ? 'saveIt' : 'stay')}</Button>
      </Line>
    </div>
  );
}

/** The name of a screen opened from another one: big letters beside its ×. */
export const Title = ({ children }: { children: ReactNode }) => <span className="b-title">{children}</span>;

/** One question of a form: its name in small capitals, the answer under it. */
export function Ask({ name, aside, children, htmlFor }: { name: string; aside?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="b-ask">
      <div className="b-ask-name">
        {htmlFor ? <label className="k-eyebrow" htmlFor={htmlFor}>{name}</label> : <span className="k-eyebrow">{name}</span>}
        {aside ? <span className="b-ask-aside">{aside}</span> : null}
      </div>
      {children}
    </div>
  );
}

export interface InputProps {
  /** The question, and the name for a screen reader. */
  label: string;
  value: string;
  onChange(value: string): void;
  /** An example, never the only explanation. */
  example?: string;
  error?: string | undefined;
  hint?: string;
  max?: number;
  rows?: number;
  inputMode?: 'text' | 'decimal' | 'url' | 'tel';
  /** Without the line over it: something else names it. */
  bare?: boolean;
  aside?: ReactNode;
  /** Opens the keyboard at once. */
  focus?: boolean;
}
/** A question and a white field under it, with an example inside. It grows with what is written. */
export function Input({ label, value, onChange, example, error, hint, max, rows = 1, inputMode, bare = false, aside, focus = false }: InputProps) {
  const id = useId();
  const field = (
    <>
      <span className="b-input" data-wrong={Boolean(error) || undefined}>
        <span aria-hidden="true">{value || example || ' '}{'\u200b'}</span>
        <textarea
          id={id}
          rows={rows}
          autoFocus={focus}
          aria-label={label}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          placeholder={example}
          value={value}
          maxLength={max}
          inputMode={inputMode}
          enterKeyHint="done"
          autoCapitalize={inputMode ? 'none' : 'sentences'}
          onFocus={() => feel('dotyk')}
          onChange={(event) => onChange(rows === 1 ? event.target.value.replace(/\n/g, ' ') : event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || rows > 1) return;
            event.preventDefault();
            event.currentTarget.blur();
          }}
        />
      </span>
      {error ? <p id={`${id}-note`} className="b-wrong" role="alert">{error}</p> : hint ? <p id={`${id}-note`} className="b-hint">{hint}</p> : null}
    </>
  );
  return bare ? <div className="b-ask">{field}</div> : <Ask name={label} aside={aside} htmlFor={id}>{field}</Ask>;
}

/** One of a few in a row of equal small boxes; the chosen one is ink. */
export function Picks<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; name: string; disabled?: boolean }[]; value: NoInfer<T> | null; onChange(value: NoInfer<T>): void }) {
  return (
    <div className="b-picks" role="radiogroup" aria-label={label}>
      {options.map(({ id, name, disabled }) => (
        <button key={id} type="button" role="radio" aria-checked={id === value} aria-disabled={disabled || undefined} data-press="" onClick={() => {
          if (disabled) return feel('opor');
          if (id === value) return;
          feel('zatrzask');
          onChange(id);
        }}>{name}</button>
      ))}
    </div>
  );
}

export const noText = (): L10n => ({ pl: '', en: '', it: '' });

export interface Picked {
  /** What the method takes, once the file has arrived. */
  photo: NewPhoto | null;
  preview: string | null;
  busy: boolean;
  failed: ApiError | null;
  /** The phone will not ask again. */
  denied: 'camera' | 'library' | null;
  pick(from: 'camera' | 'library'): Promise<NewPhoto | null>;
  again(): Promise<NewPhoto | null>;
  clear(): void;
}
/** One photo: from the phone to the server, with the picture on the screen the whole time. */
export function usePhoto(purpose: UploadPurpose): Picked {
  const [state, setState] = useState<{ file: Blob | null; preview: string | null; photo: NewPhoto | null; busy: boolean; failed: ApiError | null; denied: 'camera' | 'library' | null }>({
    file: null, preview: null, photo: null, busy: false, failed: null, denied: null,
  });
  const turn = useRef(0);
  const url = state.preview;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const send = async (file: Blob, mine: number): Promise<NewPhoto | null> => {
    setState((s) => ({ ...s, busy: true, failed: null }));
    try {
      const photo = await data.engine.media.upload(file, purpose);
      if (mine !== turn.current) return null;
      setState((s) => ({ ...s, photo, busy: false }));
      feel('klocek');
      return photo;
    } catch (error) {
      if (mine === turn.current) {
        feel('odmowa');
        setState((s) => ({ ...s, busy: false, failed: error as ApiError }));
      }
      return null;
    }
  };
  return {
    ...state,
    async pick(from) {
      const got = await getPhoto({ from }).catch(() => null);
      if (got === null) return null;
      if (got.status === 'denied') setState((s) => ({ ...s, denied: from }));
      if (got.status !== 'photo') return null;
      const mine = ++turn.current;
      setState({ file: got.file, preview: URL.createObjectURL(got.file), photo: null, busy: true, failed: null, denied: null });
      return send(got.file, mine);
    },
    async again() {
      return state.file ? send(state.file, ++turn.current) : null;
    },
    clear() {
      turn.current += 1;
      setState({ file: null, preview: null, photo: null, busy: false, failed: null, denied: null });
    },
  };
}

/** Two ways to a photo and the reason, before the phone asks for its permission. */
export function PhotoSource({ picked, onPhoto, quiet = false }: { picked: Picked; onPhoto?(photo: NewPhoto): void; quiet?: boolean }) {
  const t = useT(copy);
  const w = useWords();
  const take = async (from: 'camera' | 'library') => {
    const photo = await picked.pick(from);
    if (photo) onPhoto?.(photo);
  };
  const again = async () => {
    const photo = await picked.again();
    if (photo) onPhoto?.(photo);
  };
  if (picked.failed) {
    return (
      <div className="b-refused" role="alert">
        <span className="k-square"><Icon name="warning" size={16} /></span>
        <div>
          <p>{t('failedPhoto')}</p>
          <Button size="small" look="soft" icon="refresh" onPress={() => void again()}>{w.buttons.retry}</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="b-hug">
      <Line>
        <Button look="quiet" icon="camera" disabled={picked.busy} onPress={() => void take('camera')}>{t('camera')}</Button>
        <Button look="quiet" icon="image" disabled={picked.busy} onPress={() => void take('library')}>{t('gallery')}</Button>
      </Line>
      <Denied picked={picked} />
      {picked.denied || quiet ? null : <p className="b-hint">{t('photoWhy')}</p>}
    </div>
  );
}

/** The phone said no to the camera or the photos: where to change it. */
export function Denied({ picked }: { picked: Picked }) {
  const w = useWords();
  if (!picked.denied) return null;
  return (
    <div className="b-refused k-rise" role="alert">
      <span className="k-square"><Icon name="lock" size={16} /></span>
      <div>
        <p>{picked.denied === 'camera' ? w.permissions.cameraPhoto.off : w.permissions.photos.off}</p>
        <TextButton onPress={() => void open.settings()}>{w.buttons.openSettings}</TextButton>
      </div>
    </div>
  );
}

/** Attributes of a piece the guest sees, in the guest's colours. A world only repaints together with its look. */
export function useGuestSide() {
  return { 'data-world': 'guest', 'data-theme': useSyncExternalStore(onTheme, look) } as const;
}
