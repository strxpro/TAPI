/** The card in edit mode: the same card, its words are fields now. Under it the details. Only what was changed is sent. */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useMutation, useProblem, type Problem } from '../../api';
import type { BizVenue, L10n, Locale, Mood, VenueKind, VenueLinks, VenuePatch } from '../../api/contract';
import { MOODS, TEXT, VENUE_KINDS } from '../../config/business';
import { storage } from '../../feel/bridge';
import { LOCALES, useT } from '../../i18n/core';
import { Button, Chips, feel, Icon, KIND_ICON, Photo, Screen, Segments, SwitchRow, toneFor, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Ask, Input, LeaveAsk, Refused, Title, Trouble, useBiz, useLeave, useWords } from './common';
import { linkOf } from './links';
import './venue.css';

const LINKS = ['website', 'instagram', 'facebook', 'googleProfile', 'googleReview'] as const;
type LinkKey = (typeof LINKS)[number];

/** What stands in the fields. Links and the phone stay as they were typed until they are sent. */
interface Form {
  name: string;
  kind: VenueKind;
  tagline: L10n;
  about: L10n;
  address: string;
  district: string;
  phone: string;
  links: Record<LinkKey, string>;
  priceLevel: 1 | 2 | 3 | null;
  moods: Mood[];
}
const formOf = (venue: BizVenue): Form => ({
  // A new name that waits for TAPI is what the owner wants, so that is what stands here.
  name: venue.pendingChange?.name ?? venue.name,
  kind: venue.kind,
  tagline: venue.tagline,
  about: venue.about,
  address: venue.pendingChange?.address ?? venue.address,
  district: venue.district ?? '',
  phone: venue.phone ?? '',
  links: { website: venue.links.website ?? '', instagram: venue.links.instagram ?? '', facebook: venue.links.facebook ?? '', googleProfile: venue.links.googleProfile ?? '', googleReview: venue.links.googleReview ?? '' },
  priceLevel: venue.priceLevel,
  moods: venue.moods,
});
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const draftKey = (venueId: string) => `biz.card.${venueId}`;
function draftOf(venueId: string): Partial<Form> {
  try {
    return JSON.parse(storage.get(draftKey(venueId)) ?? '{}') as Partial<Form>;
  } catch {
    return {};
  }
}

export default function Card(props: ScreenProps<'biz.card'>) {
  const t = useT(copy);
  const { venue, error, again } = useBiz();
  const head = { left: <Title>{t('card')}</Title>, onClose: () => router.back() };
  if (error) return <Screen {...head}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen {...head}><Wait blocks={[1.2, 1, 2]} /></Screen>;
  return <Editor key={venue.id} venue={venue} {...props} />;
}

function Editor({ venue, entryKey }: ScreenProps<'biz.card'> & { venue: BizVenue }) {
  const t = useT(copy);
  const w = useWords();
  const owner = venue.role === 'owner';
  const base = useMemo(() => formOf(venue), [venue]);
  const [change, setChange] = useState<Partial<Form>>(() => (owner ? draftOf(venue.id) : {}));
  const [restored] = useState(() => Object.keys(change).length > 0);
  const [language, setLanguage] = useState<Locale>('pl');
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const save = useMutation('biz.venue.update');
  const show = useMutation('biz.venue.update');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const form: Form = { ...base, ...change };
  const changed = (Object.keys(change) as (keyof Form)[]).filter((key) => !same(change[key], base[key]));
  const dirty = changed.length > 0;
  const leave = useLeave(entryKey, dirty);
  useEffect(() => {
    if (owner) storage.set(draftKey(venue.id), dirty ? JSON.stringify(change) : null);
  }, [owner, venue.id, dirty, change]);

  const put = <K extends keyof Form>(key: K, value: Form[K]) => {
    setChange((before) => ({ ...before, [key]: value }));
    if (Object.keys(wrong).length) setWrong({});
  };
  const problem: Problem | null = useProblem(save.error);
  const errorOf = (field: string): string | undefined => wrong[field] ?? problem?.fields[field];

  const send = async (then: 'stay' | 'leave' = 'stay') => {
    const bad: Record<string, string> = {};
    const patch: VenuePatch = {};
    for (const key of changed) {
      if (key === 'links') {
        const links: Partial<VenueLinks> = {};
        for (const link of LINKS) {
          if (form.links[link] === base.links[link]) continue;
          const address = linkOf(link, form.links[link]);
          if (address === undefined) bad[`links.${link}`] = t('badLink');
          else links[link] = address;
        }
        patch.links = links;
      } else if (key === 'phone') {
        if (/[^\d\s+()-]/.test(form.phone)) bad.phone = t('badPhone');
        patch.phone = form.phone.trim() || null;
      } else if (key === 'district') patch.district = form.district.trim() || null;
      else Object.assign(patch, { [key]: form[key] });
    }
    if (!form.name.trim()) bad.name = t('required');
    if (!form.address.trim()) bad.address = t('required');
    if (Object.keys(bad).length) {
      feel('opor');
      setWrong(bad);
      leave.stay();
      requestAnimationFrame(() => box.current?.querySelector('[aria-invalid=true]')?.scrollIntoView({ block: 'center' }));
      return;
    }
    const done = await save.run({ venueId: venue.id, patch });
    if (!done.ok) {
      leave.stay();
      return;
    }
    feel('zgoda');
    storage.set(draftKey(venue.id), null);
    setChange({});
    if (then === 'leave') leave.go();
  };
  const drop = () => {
    storage.set(draftKey(venue.id), null);
    leave.go();
  };

  const missing = !form.about[language].trim() && !form.tagline[language].trim() && language !== 'pl';
  const footer = leave.asking
    ? <LeaveAsk onDrop={drop} onSave={() => void send('leave')} busy={save.busy} />
    : dirty ? <Button busy={save.busy} onPress={() => void send()}>{w.buttons.saveChanges}</Button> : undefined;
  const lead = !owner ? t('ownerOnly') : restored && dirty ? t('back') : t('cardLead');
  const row = (key: string, label: string, value: string, onChange: (text: string) => void, inputMode?: 'tel' | 'url', max?: number) => (
    <Row key={key} label={label} value={value} onChange={onChange} error={errorOf(key)} {...(inputMode && { inputMode })} {...(max && { max })} />
  );

  return (
    <Screen scroll scrollRef={box} left={<Title>{t('card')}</Title>} onClose={() => router.back()} footer={footer}>
      <p className="b-lead">{lead}</p>
      {save.error && !Object.keys(problem?.fields ?? {}).length ? <Refused error={save.error} /> : null}
      <fieldset className="b-set b-form" disabled={!owner}>
        <article className="bv-card" data-edit="" data-tone="card">
          <button type="button" className="bv-photo" data-tone={toneFor(venue.id)} data-press="" disabled={!owner} aria-label={t('photosTitle')} onClick={() => (feel('dotyk'), router.push('biz.photos'))}>
            {venue.photos[0] ? <Photo photo={venue.photos[0]} /> : <Icon name={KIND_ICON[venue.kind]} size={34} />}
            {owner ? <span className="bv-photo-do"><Icon name="camera" size={15} />{t(venue.photos.length ? 'photosTitle' : 'addPhoto')}</span> : null}
          </button>
          <div className="bv-body">
            <div className="bv-name"><Input bare label={t('name')} example={t('name')} value={form.name} max={TEXT.venueName} onChange={(name) => put('name', name)} error={errorOf('name')} /></div>
            <Segments label={t('language')} value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
            <Input bare label={t('tagline')} example={t('taglineExample')} max={TEXT.tagline} value={form.tagline[language]} onChange={(text) => put('tagline', { ...form.tagline, [language]: text })} error={errorOf(`tagline.${language}`)} />
            <Input bare label={t('about')} example={t('aboutExample')} rows={4} max={TEXT.about} value={form.about[language]} onChange={(text) => put('about', { ...form.about, [language]: text })} error={errorOf(`about.${language}`)} {...(missing && { hint: t('missing') })} />
          </div>
        </article>

        <Ask name={t('contact')}>
          <div className="bv-rows">
            {row('address', t('address'), form.address, (text) => put('address', text), undefined, TEXT.address)}
            {row('district', t('district'), form.district, (text) => put('district', text))}
            {row('phone', t('phone'), form.phone, (text) => put('phone', text), 'tel')}
            {LINKS.map((key) => row(`links.${key}`, t(key), form.links[key], (text) => put('links', { ...form.links, [key]: text }), 'url'))}
          </div>
          {venue.status === 'verified' && (changed.includes('name') || changed.includes('address')) ? <p className="b-hint k-rise">{t('nameCheck')}</p> : null}
        </Ask>
      </fieldset>

      {owner ? (
        <div className="b-form" style={{ paddingTop: 16 }}>
          <Ask name={t('kind')}><Chips label={t('kind')} value={[form.kind]} onChange={(next) => put('kind', next.find((id) => id !== form.kind) ?? form.kind)} options={(Object.keys(VENUE_KINDS) as VenueKind[]).map((id) => ({ id, name: w.venueKinds[id] }))} /></Ask>
          <Ask name={t('moods')}><Chips label={t('moods')} value={form.moods} onChange={(moods) => put('moods', moods)} options={(Object.keys(MOODS) as Mood[]).map((id) => ({ id, name: w.moods[id] }))} /></Ask>
          <Ask name={t('price')}>
            <Segments label={t('price')} value={form.priceLevel === null ? null : (String(form.priceLevel) as '1' | '2' | '3')} onChange={(id) => put('priceLevel', Number(id) as 1 | 2 | 3)}
              options={[{ id: '1', name: t('cheap') }, { id: '2', name: t('middle') }, { id: '3', name: t('dear') }]} />
          </Ask>
          <SwitchRow icon="eye" value={!venue.hidden} disabled={show.busy} sub={venue.hidden ? w.venue.hidden.body : t('visibleSub')} onChange={(visible) => void show.run({ venueId: venue.id, patch: { hidden: !visible } })}>{t('visibility')}</SwitchRow>
          {show.error ? <Refused error={show.error} /> : null}
        </div>
      ) : null}
    </Screen>
  );
}

/** A detail: its name on the left, what stands there on the right. */
function Row({ label, value, onChange, error, inputMode, max }: { label: string; value: string; onChange(text: string): void; error: string | undefined; inputMode?: 'tel' | 'url'; max?: number }) {
  const id = useId();
  return (
    <div className="bv-row" data-wrong={error ? '' : undefined}>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-label={label} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${id}-note` : undefined} value={value} maxLength={max} inputMode={inputMode} autoComplete="off" autoCorrect="off" spellCheck={false}
        autoCapitalize={inputMode ? 'none' : 'words'} enterKeyHint="done" placeholder="–" onFocus={() => feel('dotyk')} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()} />
      {error ? <p id={`${id}-note`} className="b-wrong" role="alert">{error}</p> : null}
    </div>
  );
}
