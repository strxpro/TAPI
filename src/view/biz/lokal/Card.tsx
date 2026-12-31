/** The card in edit mode: at the top the place as guests see it, changing with every letter and every hue; under it the fields. Only what was changed is sent. */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useMutation, useProblem, type Problem } from '../../api';
import type { BizVenue, L10n, Locale, Mood, VenueKind, VenueLinks, VenuePatch, VenueTrait } from '../../api/contract';
import { MOODS, TEXT, TRAIT, TRAITS, VENUE_KINDS } from '../../config/business';
import { storage } from '../../feel/bridge';
import { LOCALES, useFormat, useT } from '../../i18n/core';
import { Button, Chips, feel, Icon, Nazwa, Okno, Segments, SwitchRow, TextButton, Wait, ZnakLokalu } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { hueFor, look, tones } from '../../theme';
import { HUE, Part, Sun, Way } from '../dzis/Sun';
import { copy } from './copy';
import { profil } from './profil';
import { Input, LeaveAsk, Refused, Trouble, useBiz, useLeave, useWords } from './common';
import { Range } from './Frame';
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
  email: string;
  emailPublic: boolean;
  links: Record<LinkKey, string>;
  priceLevel: 1 | 2 | 3 | null;
  moods: Mood[];
  traits: VenueTrait[];
  /** `null` = the hue of the first photo. */
  hue: number | null;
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
  email: venue.email ?? '',
  emailPublic: venue.emailPublic ?? false,
  links: { website: venue.links.website ?? '', instagram: venue.links.instagram ?? '', facebook: venue.links.facebook ?? '', googleProfile: venue.links.googleProfile ?? '', googleReview: venue.links.googleReview ?? '' },
  priceLevel: venue.priceLevel,
  moods: venue.moods,
  traits: venue.traits ?? [],
  hue: venue.hueChosen ? venue.hue ?? null : null,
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
  const head = { name: t('card'), help: 'biz.card', onClose: () => router.back() } as const;
  if (error) return <Sun {...head} top={<Trouble error={error} onAgain={again} />} />;
  if (!venue) return <Sun {...head} top={<Wait blocks={[1.2, 3, 1]} />} />;
  return <Editor key={venue.id} venue={venue} {...props} />;
}

function Editor({ venue, entryKey }: ScreenProps<'biz.card'> & { venue: BizVenue }) {
  const t = useT(copy);
  const p = useT(profil);
  const w = useWords();
  const f = useFormat();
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
      } else if (key === 'email') {
        const email = form.email.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) bad.email = p('emailBad');
        patch.email = email || null;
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
  const row = (key: string, label: string, value: string, onChange: (text: string) => void, inputMode?: 'tel' | 'url' | 'email', max?: number) => (
    <Row key={key} label={label} value={value} onChange={onChange} error={errorOf(key)} {...(inputMode && { inputMode })} {...(max && { max })} />
  );
  // What the guests would see now, with the hue under the finger.
  const own = venue.photos[0]?.hue ?? hueFor(form.kind);
  const hue = form.hue ?? own ?? hueFor(form.kind);
  const seen = { ...venue, name: form.name || venue.name, kind: form.kind, hue };
  const rainbow = useMemo(() => Array.from({ length: 13 }, (_, i) => tones(i * 30, look()).full).join(','), []);
  const traits = (Object.keys(TRAITS) as VenueTrait[]).filter((id) => { const { kinds } = TRAITS[id]; return form.traits.includes(id) || !kinds || kinds.includes(form.kind); });

  return (
    <Sun
      hue={hue}
      name={t('card')}
      help="biz.card"
      onClose={() => router.back()}
      scrollRef={box}
      footer={footer}
      top={
        <>
          <div className="bv-seen">
            <button type="button" className="bv-logo" data-press="" disabled={!owner} aria-label={p(venue.logo ? 'logoChange' : 'logoAdd')} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('venue-logo', {})}>
              <ZnakLokalu venue={seen} size={56} />{owner ? <i aria-hidden="true"><Icon name={venue.logo ? 'edit' : 'plus'} size={13} weight={2.8} /></i> : null}
            </button>
            <span>{w.venueKinds[form.kind]}{form.district ? ` · ${form.district}` : ''}</span>
          </div>
          <Nazwa as="h2" max={84} lines={2} className="bv-name-big">{seen.name}</Nazwa>
          {f.pick(form.tagline) ? <p className="bv-tagline">{form.tagline[language] || f.pick(form.tagline)}</p> : null}
          <button type="button" className="bv-window" data-small="" data-press="" data-morph="biz-card" disabled={!owner} aria-label={t('photosTitle')} onPointerDown={() => feel('dotyk')} onClick={() => router.push('biz.photos')}>
            <Okno photo={venue.photos[0] ?? null} kind={form.kind} hue={hue} home={({ w: wide, h }) => { const side = h / 1.14; return { x: (wide - side) / 2, y: 0, w: side, h }; }} glow />
            {owner ? <span className="bv-plate"><Icon name="camera" size={16} weight={2.2} />{t(venue.photos.length ? 'photosTitle' : 'addPhoto')}</span> : null}
          </button>
        </>
      }
    >
      {!owner || (restored && dirty) || (save.error && !Object.keys(problem?.fields ?? {}).length) ? (
        <div className="bv-notes">
          <p className="su-text">{!owner ? t('ownerOnly') : restored && dirty ? t('back') : null}</p>
          {save.error && !Object.keys(problem?.fields ?? {}).length ? <Refused error={save.error} /> : null}
        </div>
      ) : null}
      {owner ? (
        <Part title={p('hue')} {...(form.hue !== null && venue.photos[0] && { aside: <button type="button" className="bv-all" data-press="" onClick={() => (feel('dotyk'), put('hue', null))}>{p('huePhoto')}</button> })}>
          <div style={{ '--rainbow': rainbow } as object}><Range hue label={p('hue')} value={hue} min={0} max={359} step={1} onChange={(next) => put('hue', next)} /></div>
          <p className="su-text">{p('hueText')}</p>
        </Part>
      ) : null}
      <fieldset className="b-set b-parts" disabled={!owner}>
        <Part title={p('wordsPart')}>
          <div className="bv-name"><Input label={t('name')} example={t('name')} value={form.name} max={TEXT.venueName} onChange={(name) => put('name', name)} error={errorOf('name')} /></div>
          {venue.status === 'verified' && (changed.includes('name') || changed.includes('address')) ? <p className="su-text k-rise">{t('nameCheck')}</p> : null}
          <Segments label={t('language')} value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
          <Input label={t('tagline')} example={t('taglineExample')} max={TEXT.tagline} value={form.tagline[language]} onChange={(text) => put('tagline', { ...form.tagline, [language]: text })} error={errorOf(`tagline.${language}`)} />
          <Input label={t('about')} example={t('aboutExample')} rows={4} max={TEXT.about} value={form.about[language]} onChange={(text) => put('about', { ...form.about, [language]: text })} error={errorOf(`about.${language}`)} {...(missing && { hint: t('missing') })} />
        </Part>
        <Part title={t('contact')}>
          <div className="bv-rows">
            {row('address', t('address'), form.address, (text) => put('address', text), undefined, TEXT.address)}
            {row('district', t('district'), form.district, (text) => put('district', text))}
            {row('phone', t('phone'), form.phone, (text) => put('phone', text), 'tel')}
            {row('email', p('email'), form.email, (text) => put('email', text), 'email')}
            {LINKS.map((key) => row(`links.${key}`, t(key), form.links[key], (text) => put('links', { ...form.links, [key]: text }), 'url'))}
          </div>
          {form.email.trim() ? <SwitchRow icon="mail" value={form.emailPublic} disabled={!owner} onChange={(emailPublic) => put('emailPublic', emailPublic)}>{p('emailPublic')}</SwitchRow> : null}
        </Part>
      </fieldset>

      {owner ? (
        <>
          <Part title={t('kind')}><Chips label={t('kind')} value={[form.kind]} onChange={(next) => put('kind', next.find((id) => id !== form.kind) ?? form.kind)} options={(Object.keys(VENUE_KINDS) as VenueKind[]).map((id) => ({ id, name: w.venueKinds[id] }))} /></Part>
          <Part title={t('moods')}><Chips label={t('moods')} value={form.moods} onChange={(moods) => put('moods', moods)} options={(Object.keys(MOODS) as Mood[]).map((id) => ({ id, name: w.moods[id] }))} /></Part>
          <Part title={p('traits')} aside={p('traitsUp', { max: TRAIT.max })}><Chips label={p('traits')} value={form.traits} onChange={(next) => (next.length > TRAIT.max ? feel('opor') : put('traits', next))} options={traits.map((id) => ({ id, name: f.pick(TRAITS[id].name) }))} /></Part>
          <Part title={t('price')}>
            <Segments label={t('price')} value={form.priceLevel === null ? null : (String(form.priceLevel) as '1' | '2' | '3')} onChange={(id) => put('priceLevel', Number(id) as 1 | 2 | 3)}
              options={[{ id: '1', name: t('cheap') }, { id: '2', name: t('middle') }, { id: '3', name: t('dear') }]} />
          </Part>
          <Part title={t('visibility')}>
            <SwitchRow icon="eye" value={!venue.hidden} disabled={show.busy} sub={venue.hidden ? w.venue.hidden.body : t('visibleSub')} onChange={(visible) => void show.run({ venueId: venue.id, patch: { hidden: !visible } })}>{t('visibility')}</SwitchRow>
            {show.error ? <Refused error={show.error} /> : null}
            <Way icon="mail" hue={HUE.bookings} sub={p('invoiceSub')} onPress={() => sheets.open('invoice-data', {})}>{p('invoicePart')}</Way>
            <TextButton onPress={() => router.push('biz.preview')}>{t('guestEyes')}</TextButton>
          </Part>
        </>
      ) : null}
    </Sun>
  );
}

/** A detail: its name on the left, what stands there on the right. */
function Row({ label, value, onChange, error, inputMode, max }: { label: string; value: string; onChange(text: string): void; error: string | undefined; inputMode?: 'tel' | 'url' | 'email'; max?: number }) {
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
