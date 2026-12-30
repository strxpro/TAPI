/** What both editors are made of. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { data, useProblem } from '../../api';
import type { L10n, LatLng, Locale, NewPhoto, Photo as ApiPhoto } from '../../api/contract';
import { getPhoto, open, storage } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { Block, Button, Choice, feel, Photo, Text, TextButton, Word } from '../../kit';
import { CityMap } from '../../map';
import { sheets } from '../../shell/app';
import { look, pairOf } from '../../theme';
import { useWords } from '../ludzie/shared';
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
    <Block tone="open" grow={0} pad="6px 20px" radius={28}>
      <div className="k-pair k-text k-small" style={{ alignItems: 'center' }}><span>{t('draft')}</span><TextButton onPress={onDrop}>{t('draftDrop')}</TextButton></div>
    </Block>
  );
}

/** Which language is being written, and which are still empty. */
export function Languages({ value, onChange, texts }: { value: Locale; onChange(next: Locale): void; texts: readonly L10n[] }) {
  const t = useT(copy);
  const lacks = (['en', 'it'] as const).filter((locale) => texts.some((text) => text.pl.trim() && !text[locale].trim()));
  return (
    <>
      <Choice<Locale> label={t('language')} value={value} onChange={onChange} height={60} big={1.4} options={(['pl', 'en', 'it'] as const).map((id) => ({ id, name: t(id) }))} />
      {lacks.length ? <Text kind="small" style={{ padding: '4px 16px 8px' }}>{t('missing', { languages: lacks.map((one) => t(one === 'en' ? 'langEn' : 'langIt')).join(', ') })}</Text> : null}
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
    <>
      <Block tone="block" height={shown ? 250 : 96} pad={shown ? 0 : 18} label={shown ? t('coverChange') : t('cover')} onPress={() => void pick()} disabled={busy} {...(busy && { className: 'k-breathe' })}>
        {shown ? <Photo photo={shown} alt={title} /> : <Word align="middle" valign="middle">{busy ? t('coverBusy') : t('cover')}</Word>}
      </Block>
      {shown ? <div className="k-pair k-text k-small" style={{ padding: '0 16px' }}><TextButton disabled={busy} onPress={() => void pick()}>{busy ? t('coverBusy') : t('coverChange')}</TextButton><TextButton disabled={busy} onPress={() => onChange(null)}>{t('coverRemove')}</TextButton></div> : null}
      {denied || problem ? <Text kind="small" style={{ padding: '2px 16px 8px' }}>{denied ? t('coverDenied') : `${problem?.title}. ${problem?.body}`}</Text> : null}
    </>
  );
}

export function PinBlock({ at, name, onChange, error }: { at: LatLng | null; name: string; onChange(at: LatLng): void; error?: string | undefined }) {
  const t = useT(copy);
  const locale = useLocale();
  const dark = look() === 'dark';
  const [field, ink] = pairOf('open', look());
  const choose = async () => {
    const next = await sheets.ask('city-pin', { at });
    if (next) onChange(next);
  };
  return (
    <>
      <Block tone={at ? 'card' : 'open'} height={at ? 236 : 96} pad={at ? 8 : 18} label={at ? `${t('pinSet')}. ${t('pinMove')}` : t('pin')} onPress={() => void choose()}>
        {at ? (
          <>
            <div aria-hidden="true" style={{ position: 'relative', flex: 1, borderRadius: 32, overflow: 'hidden', pointerEvents: 'none' }}>
              <CityMap key={`${at.lat},${at.lng}`} start={{ ...at, zoom: 15 }} pins={[{ id: 'here', ...at, label: name.trim() || t('pinSet'), tone: { field: dark ? ink : field, ink: dark ? field : ink } }]} selectedId="here" theme={look()} locale={locale} reducedMotion quality="low" onLink={(url) => void open.url(url, true)} style={{ position: 'absolute', inset: 0 }} />
            </div>
            <Word grow={0} height={52} align="middle" valign="middle" style={{ margin: '6px 12px 2px' }}>{t('pinMove')}</Word>
          </>
        ) : <Word align="middle" valign="middle">{t('pin')}</Word>}
      </Block>
      {error ? <Text kind="small" style={{ padding: '2px 16px 8px' }}>{error}</Text> : null}
    </>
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
      <Block tone="open" height={132} label={undo} onPress={() => { feel('cofnij'); setLeft(null); }}>
        <Word valign="middle" style={{ marginBottom: 8 }}>{undo}</Word>
        <Text kind="small">{leaving(left)}</Text>
      </Block>
    );
  }
  return (
    <>
      <Text kind="small" style={{ padding: '16px 16px 4px' }}>{effect}</Text>
      <Button tone="no" busy={busy} onPress={() => setLeft(SECONDS)}>{name}</Button>
    </>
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
