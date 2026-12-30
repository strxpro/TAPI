/** What both editors are made of. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { data, useProblem } from '../../api';
import type { L10n, LatLng, Locale, NewPhoto, Photo as ApiPhoto } from '../../api/contract';
import { getPhoto, storage } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Photo, Segments, TextButton } from '../../kit';
import { sheets } from '../../shell/app';
import { Where } from '../kolejka/Card';
import { useWords } from '../ludzie/shared';
import { Lead, Note, Warn } from '../parts';
import { copy } from './copy';

export const NO_TEXT: L10n = { pl: '', en: '', it: '' };

/** A form that survives the phone killing the app: every change is written down, saving throws it away. */
export function useDraft<T>(key: string, start: T): { form: T; set(change: Partial<T>): void; dirty: boolean; found: boolean; drop(): void } {
  const [found, setFound] = useState(false);
  const first = useRef(start);
  const [form, setForm] = useState<T>(() => {
    try {
      const kept = storage.get(key);
      if (kept) return { ...start, ...(JSON.parse(kept) as T) };
    } catch {
      // A broken draft is no draft.
    }
    return start;
  });
  const dirty = JSON.stringify(form) !== JSON.stringify(first.current);
  // Only the draft that was there when the form opened is worth mentioning.
  useEffect(() => {
    if (dirty) setFound(true);
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void storage.set(key, dirty ? JSON.stringify(form) : null), 250);
    return () => clearTimeout(timer);
  }, [key, form, dirty]);
  const last = useRef({ form, dirty });
  last.current = { form, dirty };
  const over = useRef(false);
  useEffect(() => () => {
    if (!over.current) void storage.set(key, last.current.dirty ? JSON.stringify(last.current.form) : null);
  }, [key]);
  const set = useCallback((change: Partial<T>) => setForm((before) => ({ ...before, ...change })), []);
  const drop = useCallback(() => {
    over.current = true;
    void storage.set(key, null);
    setForm(first.current);
    setFound(false);
    queueMicrotask(() => (over.current = false));
  }, [key]);
  return { form, set, dirty, found, drop };
}

export function DraftNote({ onDrop }: { onDrop(): void }) {
  const t = useT(copy);
  return (
    <div className="tr-draft"><Note>{t('draft')}</Note><TextButton onPress={onDrop}>{t('draftDrop')}</TextButton></div>
  );
}

/** Which language is being written, and which are still empty. */
export function Languages({ value, onChange, texts }: { value: Locale; onChange(next: Locale): void; texts: readonly L10n[] }) {
  const t = useT(copy);
  const lacks = (['en', 'it'] as const).filter((locale) => texts.some((text) => text.pl.trim() && !text[locale].trim()));
  return (
    <>
      <Segments<Locale> label={t('language')} value={value} onChange={onChange} options={(['pl', 'en', 'it'] as const).map((id) => ({ id, name: t(id) }))} />
      {lacks.length ? <Note>{t('missing', { languages: lacks.map((one) => t(one === 'en' ? 'langEn' : 'langIt')).join(', ') })}</Note> : null}
    </>
  );
}

/** The language in which the server found something wrong, so that the field with the message is on the screen. */
export const wrongLanguage = (fields: Record<string, string>, now: Locale): Locale | null => {
  const found = Object.keys(fields).map((key) => /\.(pl|en|it)$/.exec(key)?.[1] as Locale | undefined).filter((one) => one !== undefined);
  return found.length && !found.includes(now) ? (found[0] ?? null) : null;
};

export function Cover({ photo, onChange, purpose, title }: { photo: NewPhoto | null; onChange(photo: NewPhoto | null): void; purpose: 'event' | 'spot'; title: string }) {
  const t = useT(copy);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [denied, setDenied] = useState(false);
  const problem = useProblem(error);
  const pick = async () => {
    if (busy) return;
    setError(null);
    setDenied(false);
    try {
      const picked = await getPhoto({ from: 'library' });
      if (picked.status === 'denied') setDenied(true);
      if (picked.status !== 'photo') return;
      setBusy(true);
      onChange(await data.engine.media.upload(picked.file, purpose));
      feel('zatrzask');
    } catch (thrown) {
      setError(thrown);
    } finally {
      setBusy(false);
    }
  };
  const shown: ApiPhoto | null = photo && { ...photo, id: photo.ref };
  return (
    <div className="tr-cover">
      {shown ? <Photo photo={shown} alt={title} height={210} radius={20} {...(busy && { className: 'k-breathe' })} /> : null}
      {shown ? <div className="tr-draft"><TextButton disabled={busy} onPress={() => void pick()}>{busy ? t('coverBusy') : t('coverChange')}</TextButton><TextButton disabled={busy} onPress={() => onChange(null)}>{t('coverRemove')}</TextButton></div>
        : <Lead look="paper" icon="camera" title={busy ? t('coverBusy') : t('cover')} label={busy ? t('coverBusy') : t('cover')} onPress={() => void pick()} />}
      {denied || problem ? <Warn role="alert">{denied ? t('coverDenied') : `${problem?.title}. ${problem?.body}`}</Warn> : null}
    </div>
  );
}

export function PinBlock({ at, onChange, error }: { at: LatLng | null; onChange(at: LatLng): void; error?: string | undefined }) {
  const t = useT(copy);
  const choose = async () => {
    const next = await sheets.ask('city-pin', { at });
    if (next) onChange(next);
  };
  return (
    <div className="tr-cover" data-wrong={Boolean(error) || undefined}>
      {at ? (
        <>
          <Where at={at} pins={[]} zoom={16} />
          <TextButton onPress={() => void choose()}>{t('pinMove')}</TextButton>
        </>
      ) : <Lead look="paper" icon="pin" title={t('pin')} label={t('pin')} onPress={() => void choose()} />}
      {error ? <Note alert>{error}</Note> : null}
    </div>
  );
}

const SECONDS = 6;

/**
 * Something the server cannot take back. The tap starts a short countdown in the same place, one more tap stops
 * it; whoever leaves the screen meant it. Until then nothing has been sent, and the words say so.
 */
export function SecondThought({ name, effect, leaving, busy, onGo }: { name: string; effect: string; leaving(seconds: number): string; busy: boolean; onGo(): void }) {
  const undo = useWords().buttons.undo;
  const [left, setLeft] = useState<number | null>(null);
  const go = useRef(onGo);
  go.current = onGo;
  const waits = useRef(false);
  waits.current = left !== null;
  useEffect(() => {
    if (left === null) return;
    const timer = setTimeout(() => {
      if (left > 1) {
        feel('przeskok');
        return setLeft(left - 1);
      }
      waits.current = false;
      setLeft(null);
      go.current();
    }, 1000);
    return () => clearTimeout(timer);
  }, [left]);
  useEffect(() => () => {
    if (waits.current) go.current();
  }, []);
  if (left !== null) {
    return (
      <div className="tr-end">
        <Note>{leaving(left)}</Note>
        <Button look="ink" onPress={() => { feel('cofnij'); setLeft(null); }}>{undo}</Button>
      </div>
    );
  }
  return (
    <div className="tr-end">
      <Note>{effect}</Note>
      <Button look="quiet" busy={busy} onPress={() => setLeft(SECONDS)}>{name}</Button>
    </div>
  );
}

/** „12,50” → 1250. `null` = empty, `NaN` = not a price. */
export function groszeOf(text: string): number | null {
  const clean = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!clean) return null;
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : NaN;
}
export const priceText = (grosze: number | null): string => (grosze === null ? '' : String(grosze / 100).replace('.', ','));

/** After a refusal: to the first field with a sentence under it. */
export function showWrong(): void {
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('[data-active] [data-wrong], .k-screen [data-wrong]')?.scrollIntoView({ block: 'center', behavior: 'smooth' })));
}
