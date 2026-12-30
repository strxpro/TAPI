/** The page itself is the form: in the colour of the place, with its own letters. Only what was changed is sent. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useProblem, type Problem } from '../../api';
import type { BizVenue, L10n, Locale, Mood, VenueKind, VenueLinks, VenuePatch } from '../../api/contract';
import { MOODS, TEXT, VENUE_KINDS } from '../../config/business';
import { storage } from '../../feel/bridge';
import { LOCALES, useT } from '../../i18n/core';
import { Area, Block, Button, Chips, Choice, feel, Field, Screen, Text, Toggle, toneFor, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { LeaveAsk, Refused, Trouble, useBiz, useLeave, useWords, Write } from './common';
import { linkOf } from './links';
import { split } from './Venue';

const LINKS = ['website', 'instagram', 'facebook', 'googleReview'] as const;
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
  links: { website: venue.links.website ?? '', instagram: venue.links.instagram ?? '', facebook: venue.links.facebook ?? '', googleReview: venue.links.googleReview ?? '' },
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
  const back = () => router.back();
  if (error) return <Screen left={t('card')} onClose={back}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen left={t('card')} onClose={back}><Wait blocks={[1.2, 1, 2]} /></Screen>;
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
    : dirty ? <Button tone="flip" busy={save.busy} onPress={() => void send()}>{w.buttons.saveChanges}</Button> : undefined;

  return (
    <Screen scroll scrollRef={box} tone={toneFor(venue.id)} left={owner ? t('card') : t('ownerOnly')} onClose={() => router.back()} footer={footer}>
      <div className="b-own">
      <div style={{ padding: '0 14px' }}>
        <Write heading={1} height={128} label={t('name')} value={form.name} max={TEXT.venueName} onChange={(name) => put('name', name)} error={errorOf('name')} disabled={!owner} />
      </div>
      {restored && dirty ? <Text kind="note" className="b-note">{t('back')}</Text> : null}
      {venue.status === 'verified' && (changed.includes('name') || changed.includes('address')) ? <Text kind="small" className="b-note">{t('nameCheck')}</Text> : null}
      {save.error && !Object.keys(problem?.fields ?? {}).length ? <Refused error={save.error} /> : null}

      <fieldset className="b-set" disabled={!owner}>
      <Choice label={t('language')} height={60} tone="tint" activeTone="flip" value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
      <Area label={t('tagline')} tone="tint" rows={2} max={TEXT.tagline} value={form.tagline[language]} onChange={(text) => put('tagline', { ...form.tagline, [language]: text })} error={errorOf(`tagline.${language}`)} />
      <Area label={t('about')} tone="tint" rows={5} max={TEXT.about} value={form.about[language]} onChange={(text) => put('about', { ...form.about, [language]: text })} error={errorOf(`about.${language}`)} {...(missing && { hint: t('missing') })} />

      <Heading>{t('contact')}</Heading>
      <Field label={t('address')} tone="tint" autoComplete="off" maxLength={TEXT.address} value={form.address} onChange={(text) => put('address', text)} error={errorOf('address')} />
      <Field label={t('district')} tone="tint" autoComplete="off" value={form.district} onChange={(text) => put('district', text)} error={errorOf('district')} />
      <Field label={t('phone')} tone="tint" type="tel" inputMode="tel" autoComplete="off" value={form.phone} onChange={(text) => put('phone', text)} error={errorOf('phone')} />
      {LINKS.map((key) => (
        <Field key={key} label={t(key)} tone="tint" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={form.links[key]} onChange={(text) => put('links', { ...form.links, [key]: text })} error={errorOf(`links.${key}`)} />
      ))}

      </fieldset>

      {owner ? (
        <>
          <Heading>{t('kind')}</Heading>
          <Chips label={t('kind')} value={[form.kind]} onChange={(next) => put('kind', next.find((id) => id !== form.kind) ?? form.kind)} options={(Object.keys(VENUE_KINDS) as VenueKind[]).map((id) => ({ id, name: w.venueKinds[id] }))} />
          <Heading>{t('moods')}</Heading>
          <Chips label={t('moods')} value={form.moods} onChange={(moods) => put('moods', moods)} options={(Object.keys(MOODS) as Mood[]).map((id) => ({ id, name: w.moods[id] }))} />
          <Heading>{t('price')}</Heading>
          <Choice label={t('price')} height={68} tone="tint" activeTone="flip" value={form.priceLevel === null ? null : (String(form.priceLevel) as '1' | '2' | '3')} onChange={(id) => put('priceLevel', Number(id) as 1 | 2 | 3)}
            options={[{ id: '1', name: t('cheap') }, { id: '2', name: t('middle') }, { id: '3', name: t('dear') }]} />
          <div style={{ height: 14 }} />
          <Toggle label={t('visibility')} value={!venue.hidden} on={split(t('visible'))} off={split(t('hiddenNow'))} onTone="flip" offTone="flip" disabled={show.busy}
            onChange={(visible) => void show.run({ venueId: venue.id, patch: { hidden: !visible } })} />
          {venue.hidden ? <Text kind="small" className="b-note">{w.venue.hidden.body}</Text> : null}
          {show.error ? <Refused error={show.error} /> : null}
        </>
      ) : null}
      <Block tone="tint" height={1} pad={0} style={{ visibility: 'hidden' }} />
      </div>
    </Screen>
  );
}

export function Heading({ children }: { children: string }) {
  return <Text as="h2" style={{ padding: '18px 14px 4px' }}>{children}</Text>;
}
