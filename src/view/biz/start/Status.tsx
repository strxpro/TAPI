/** Where the venue stands with TAPI. Says only what the server said. */
import { useEffect, useState } from 'react';
import type { BizVenueRef } from '../../api/contract';
import { data, describeError, useMutation, useQuery, useSession } from '../../api';
import { storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Nazwa, Okno, say, Screen } from '../../kit';
import { TRIAL } from '../../config/business';
import { barwa } from '../../theme';
import { HUE, Sun, Way } from '../dzis/Sun';
import { useFullScreen } from '../../shell/bar';
import { router, sheets, worlds } from '../../shell/app';
import { copy } from './copy';
import { draftOf, emptyDraft, keepDraft, type StepName } from './draft';
import './start.css';

const WAITED = 'biz.waited';
const waited = (): string[] => (storage.get(WAITED) ?? '').split(',').filter(Boolean);

export function VenueStatus({ venue, many }: { venue: BizVenueRef; many: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = glossary[locale];
  const me = useSession()?.me?.id ?? '';
  const mine = venue.access === 'active';
  const card = useQuery('biz.venue.get', { venueId: venue.id }, { enabled: mine, pollMs: 30_000 });
  const [sure, setSure] = useState(false);
  const remove = useMutation('biz.venues.remove', { onError: (error) => say(describeError(error).title) });

  // Remembered, so the good news gets its moment when it comes.
  useEffect(() => {
    if (venue.status === 'pending' && mine && !waited().includes(venue.id)) void storage.set(WAITED, [...waited(), venue.id].join(','));
  }, [venue.id, venue.status, mine]);

  const full = card.data;
  const owner = venue.role === 'owner';
  const go = (step?: StepName) => {
    if (!full) return;
    keepDraft(draftOf(full, me, step));
    router.push('biz.start');
  };
  const state = !mine ? (venue.access === 'waiting' ? 'you' : 'refused') : venue.status;
  const says = state === 'you' ? { title: t('you'), body: t('youText') } : state === 'refused' ? { title: t('refused'), body: t('refusedText') } : words.venue[state];
  const statement = full?.statement;
  const bad = state === 'rejected' || state === 'refused' || state === 'suspended';

  const switcher = (
    <button type="button" className="st-place" data-press="" onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-venues')}><span>{venue.name}</span><Icon name="down" size={16} weight={2.8} /></button>
  );
  const first = owner && full && state === 'pending';
  return (
    <Sun
      hue={bad ? HUE.coupons : state === 'draft' ? HUE.guests : HUE.points}
      name={switcher}
      plate={false}
      top={
        <div className="st-state">
          <Nazwa as="h1" max={92} lines={3}>{says.title}</Nazwa>
          <p>{full?.inReview && state === 'suspended' ? words.venue.pending.body : says.body}</p>
          {statement && bad ? (
            <blockquote>
              <b>{words.decisionReasons[statement.reason]}</b>
              <p>{statement.text}</p>
              <footer>{f.date(statement.at, 'long', { now: data.serverNow() })}</footer>
            </blockquote>
          ) : null}
          {owner && full && state === 'rejected' ? <Button arrow onPress={() => go('address')}>{t('fix')}</Button> : null}
          {owner && full && state === 'suspended' && !full.inReview ? <Button arrow onPress={() => go('contact')}>{t('appeal')}</Button> : null}
          {state === 'refused' ? (
            <Button arrow onPress={() => {
              keepDraft({ ...emptyDraft(me), step: 'contact', claim: true, name: venue.name, venueId: venue.id });
              router.push('biz.start');
            }}>{t('again')}</Button>
          ) : null}
          {owner && full && state === 'draft' ? (
            <>
              <Button arrow onPress={() => go()}>{t('finish')}</Button>
              <Button look="quiet" busy={remove.busy} onPress={() => (sure ? void remove.run({ venueId: venue.id, confirmName: venue.name }) : setSure(true))}>{t(sure ? 'reallyRemove' : 'removeDraft')}</Button>
            </>
          ) : null}
          {state === 'you' ? <Button look="quiet" onPress={() => void worlds.enter('guest')}>{t('guest')}</Button> : null}
          {many ? <Button look="quiet" size="small" onPress={() => sheets.open('biz-venues')}>{t('other')}</Button> : null}
        </div>
      }
    >
      {first ? (
        <div className="st-more">
          <Way icon={full.done.photo ? 'check' : 'camera'} hue={HUE.coupons} sub={full.done.photo ? t('ready') : t('prepareText')} onPress={(press) => router.push('biz.photos', {}, press)}>{t('prepare')}</Way>
          <Way icon={full.done.menu ? 'check' : 'menu'} hue={HUE.points} sub={full.done.menu ? t('ready') : t('prepareText')} onPress={(press) => router.push('biz.menu', {}, press)}>{t('prepareMenu')}</Way>
          <Way icon="eye" hue={HUE.guests} sub={t('eyesText')} onPress={() => router.push('biz.preview')}>{t('eyes')}</Way>
        </div>
      ) : null}
    </Sun>
  );
}

/** The venue has just been accepted: once, and only after the wait. */
export function useGoodNews(venue: BizVenueRef | undefined): [boolean, () => void] {
  const [done, setDone] = useState(false);
  const news = !done && venue?.status === 'verified' && venue.access === 'active' && waited().includes(venue.id);
  return [news, () => {
    if (venue) void storage.set(WAITED, waited().filter((id) => id !== venue.id).join(',') || null);
    setDone(true);
  }];
}

/** The owner's own moment: the whole screen in the colour of the firm, the window opens on the place, and the first thing PRO gives waits under the thumb. */
export function GoodNews({ venue, entryKey, onDone }: { venue: BizVenueRef; entryKey: string; onDone(): void }) {
  const t = useT(copy);
  const f = useFormat();
  useFullScreen(entryKey);
  useEffect(() => feel('bum'), []);
  const venueId = venue.id;
  const owner = venue.role === 'owner';
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const card = useQuery('biz.venue.get', { venueId });
  const start = useMutation('biz.plan.startTrial', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const trial = owner && plan.data?.trialAvailable === true;
  const turnOn = async () => {
    const done = await start.run({ venueId });
    if (!done.ok) return;
    feel('stempel');
    if (done.value.until) say(t('trialOn', { date: f.date(done.value.until) }), { tone: 'yes' });
    onDone();
  };
  return (
    <div className="su st st-joy" {...barwa('biz')}>
      <Screen ground="full" nav={false} scroll footer={
        <>
          {trial ? <Button busy={start.busy} onPress={() => void turnOn()}>{t('trialNow', { days: TRIAL.days })}</Button> : null}
          <Button {...(trial && { look: 'quiet' as const })} arrow={!trial} onPress={onDone}>{t(trial ? 'skipTrial' : 'letsGo')}</Button>
        </>
      }>
        <div className="su-top st-top">
          <Nazwa as="h1" max={110} lines={3}>{`${t('onMap')}, ${venue.name}`}</Nazwa>
          <div className="st-window"><Okno photo={card.data?.photos[0] ?? null} kind={card.data?.kind ?? 'other'} hue="biz" glow home={({ w, h }) => { const side = Math.min(w * 0.86, h / 1.14); return { x: (w - side) / 2, y: 0, w: side, h: side * 1.14 }; }} /></div>
          <p>{t('onMapText')}</p>
        </div>
      </Screen>
    </div>
  );
}
