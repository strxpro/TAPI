/** What every screen of the venue needs: which venue, who asks, what went wrong, letters that are a field, a photo. */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { data, isApiError, useProblem, useQuery, type ApiError } from '../../api';
import type { BizVenue, Id, L10n, NewPhoto, UploadPurpose } from '../../api/contract';
import { getPhoto, open } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, feel, Line, Offline, Problem, Stack, Text, TextButton, Word, type Tone } from '../../kit';
import { router, useBlock, useVenueId, worlds } from '../../shell/app';
import { copy } from './copy';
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
    box.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [error]);
  if (!problem) return null;
  const plans = isApiError(error, 'limit') || (isApiError(error, 'not_allowed') && error.details.reason === 'plan');
  return (
    <Block tone="card" grow={0} pad="16px 20px">
      <div ref={box} className="b-hug" role="alert">
        <Text>{problem.title}</Text>
        <Text kind="small">{problem.body}</Text>
        {children}
        {plans && problem.button === 'seePlans' ? <Button size="small" onPress={() => router.push('biz.plan')}>{w.buttons.seePlans}</Button> : null}
      </div>
    </Block>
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
    <Stack height={172}>
      <Block tone="active" grow={1.2} pad="14px 20px"><Word align="middle" valign="middle" heading={2}>{t(onSave ? 'unsaved' : 'leave')}</Word></Block>
      <Line>
        <Block tone="no" onPress={onDrop} pad="14px 18px" disabled={busy}><Word align="middle" valign="middle">{t('drop')}</Word></Block>
        <Block tone="yes" onPress={() => (onSave ?? onStay)?.()} pad="14px 18px" disabled={busy}><Word align="middle" valign="middle">{t(onSave ? 'saveIt' : 'stay')}</Word></Block>
      </Line>
    </Stack>
  );
}

/**
 * Letters as big as the block, also while they are being written. The first touch goes on writing at the end;
 * only a cursor put between the letters turns them into an ordinary field, because there it has to be exact.
 */
export function Write({ value, onChange, label, max, height, grow, heading, error, disabled = false, autoFocus = false, align = 'start', valign = 'middle' }: {
  value: string; onChange(value: string): void; label: string; max: number; height?: number; grow?: number; heading?: 1 | 2; error?: string | undefined; disabled?: boolean; autoFocus?: boolean;
  align?: 'start' | 'middle'; valign?: 'top' | 'middle' | 'bottom';
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLElement>(null);
  const fresh = useRef(false);
  const [writing, setWriting] = useState(false);
  const [inside, setInside] = useState(false);
  const size = value.length > 34 ? 1.625 : value.length > 18 ? 2 : 2.5;
  // The cursor stands behind the last letter that is seen, wherever the letters have just moved to.
  useLayoutEffect(() => {
    const line = box.current?.querySelector('.k-word > span:last-of-type');
    if (!writing || inside || !box.current || !caret.current || !line) return;
    const home = box.current.getBoundingClientRect();
    const at = line.getBoundingClientRect();
    const empty = value.trim() === '';
    Object.assign(caret.current.style, {
      left: `${Math.min(home.width - 1, (empty ? at.left - 9 : at.right + 3) - home.left)}px`,
      top: `${at.top - home.top + at.height * 0.16}px`,
      height: `${at.height * 0.68}px`,
    });
  }, [value, writing, inside, height, error]);
  return (
    <>
      <div ref={box} className="b-write" data-inside={(writing && inside) || undefined} data-empty={value.trim() === '' || undefined} data-wrong={Boolean(error) || undefined} style={{ ...(grow !== undefined && { '--grow': grow }), ...(height !== undefined && { flex: 'none', height }) } as CSSProperties}>
        <Word align={align} valign={valign} {...(heading && { heading })}>{value.trim() || label}</Word>
        {writing && !inside ? <i ref={caret} className="b-caret" aria-hidden="true" /> : null}
        {disabled ? null : (
          <textarea
            aria-label={label}
            autoFocus={autoFocus}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? id : undefined}
            value={value}
            maxLength={max}
            rows={2}
            enterKeyHint="done"
            autoCapitalize="sentences"
            onFocus={() => {
              feel('dotyk');
              fresh.current = true;
              setInside(false);
              setWriting(true);
            }}
            onBlur={() => setWriting(false)}
            onClick={({ currentTarget: field }) => {
              if (fresh.current) field.setSelectionRange(field.value.length, field.value.length);
              else setInside(field.selectionEnd !== field.value.length);
              fresh.current = false;
            }}
            onChange={(event) => {
              fresh.current = false;
              onChange(event.target.value.replace(/\n/g, ' '));
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (/^(Arrow|Home)/.test(event.key)) setInside(true);
            }}
            style={{ fontSize: `${size}rem`, fontStretch: '72%', textAlign: align === 'middle' ? 'center' : 'start' }}
          />
        )}
      </div>
      {error ? <Text kind="note"><span id={id} role="alert">{error}</span></Text> : null}
    </>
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
export function PhotoSource({ picked, onPhoto, height = 132, quiet = false }: { picked: Picked; onPhoto?(photo: NewPhoto): void; height?: number; quiet?: boolean }) {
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
      <div className="b-hug" role="alert">
        <Text kind="small">{t('failedPhoto')}</Text>
        <Button size="small" onPress={() => void again()}>{w.buttons.retry}</Button>
      </div>
    );
  }
  return (
    <div className="b-hug">
      <Line height={height}>
        <Block tone="tint" grow={1.25} onPress={() => void take('camera')} disabled={picked.busy} pad="14px 16px"><Word align="middle" valign="middle">{t('camera')}</Word></Block>
        <Block tone="tint" onPress={() => void take('library')} disabled={picked.busy} pad="14px 16px"><Word align="middle" valign="middle">{t('gallery')}</Word></Block>
      </Line>
      {picked.denied ? (
        <div role="alert">
          <Text kind="small">{picked.denied === 'camera' ? w.permissions.cameraPhoto.off : w.permissions.photos.off}</Text>
          <Text kind="small"><TextButton onPress={() => void open.settings()}><u>{w.buttons.openSettings}</u></TextButton></Text>
        </div>
      ) : quiet ? null : <Text kind="note">{t('photoWhy')}</Text>}
    </div>
  );
}
