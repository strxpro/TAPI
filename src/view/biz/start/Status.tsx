/** Where the venue stands with TAPI. Says only what the server said. */
import { useEffect, useState } from 'react';
import type { BizVenueRef } from '../../api/contract';
import { data, describeError, useMutation, useQuery, useSession } from '../../api';
import { storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Item, List, PageHead, say, Screen, Word } from '../../kit';
import { Logo } from '../../shell/Logo';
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

  return (
    <Screen scroll>
      <PageHead
        title={says.title}
        eyebrow={<button type="button" className="dz-name" data-press="" onClick={() => { feel('ugiecie'); sheets.open('biz-venues'); }}><span>{venue.name}</span><Icon name="down" size={13} weight={2.2} /></button>}
        sub={full?.inReview && state === 'suspended' ? words.venue.pending.body : says.body}
      />
      {statement && bad ? (
        <blockquote className="st-said k-rise">
          <b>{words.decisionReasons[statement.reason]}</b>
          <p>{statement.text}</p>
          <footer>{f.date(statement.at, 'long', { now: data.serverNow() })}</footer>
        </blockquote>
      ) : null}
      {owner && full && state === 'pending' && !(full.done.photo && full.done.menu) ? (
        <List>
          {full.done.photo ? null : <Item icon="camera" onPress={(press) => router.push('biz.photos', {}, press)}>{t('prepare')}</Item>}
          {full.done.menu ? null : <Item icon="menu" onPress={(press) => router.push('biz.menu', {}, press)}>{t('prepareMenu')}</Item>}
        </List>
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
    </Screen>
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

/** The owner's own moment: the whole screen in the accent, the sign writes itself, then the name. */
export function GoodNews({ venue, entryKey, onDone }: { venue: BizVenueRef; entryKey: string; onDone(): void }) {
  const t = useT(copy);
  useFullScreen(entryKey);
  useEffect(() => feel('bum'), []);
  return (
    <Screen tone="yes" nav={false} className="st-joy" footer={<Button look="quiet" arrow onPress={onDone}>{t('letsGo')}</Button>}>
      <div className="st-joy-in">
        <Logo width={150} draw />
        <Word heading={1} align="middle" label={`${t('onMap')}, ${venue.name}`}>{`${t('onMap')}, ${venue.name}`}</Word>
        <p>{t('onMapText')}</p>
      </div>
    </Screen>
  );
}
