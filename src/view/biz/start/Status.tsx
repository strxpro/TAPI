/** Where the venue stands with TAPI. Says only what the server said. */
import { useEffect, useState } from 'react';
import type { BizVenueRef } from '../../api/contract';
import { data, describeError, useMutation, useQuery, useSession } from '../../api';
import { storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Line, say, Screen, Stack, Stamp, Text, TextButton, Word } from '../../kit';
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
    <Screen left={<TextButton label={venue.name} onPress={() => sheets.open('biz-venues')}>{venue.name}</TextButton>} right={many ? <TextButton onPress={() => sheets.open('biz-venues')}>{t('other')}</TextButton> : ''}>
      <Stack>
        <Block tone={bad ? 'action' : 'open'} grow={1.7} pad="18px 20px">
          <Word valign="middle" heading={1}>{says.title}</Word>
          <Text read>{full?.inReview && state === 'suspended' ? words.venue.pending.body : says.body}</Text>
        </Block>
        {statement && bad ? (
          <Block tone="card" grow={1} pad="18px 20px">
            <Text>{words.decisionReasons[statement.reason]}</Text>
            <Text kind="quote" read lines={5}>{statement.text}</Text>
            <Text kind="note">{f.date(statement.at, 'long', { now: data.serverNow() })}</Text>
          </Block>
        ) : null}
        {owner && full && state === 'rejected' ? <Block tone="active" grow={0.6} onPress={() => go('address')}><Word align="middle" valign="middle">{t('fix')}</Word></Block> : null}
        {owner && full && state === 'suspended' && !full.inReview ? <Block tone="active" grow={0.6} onPress={() => go('contact')}><Word align="middle" valign="middle">{t('appeal')}</Word></Block> : null}
        {state === 'refused' ? (
          <Block tone="active" grow={0.6} onPress={() => {
            keepDraft({ ...emptyDraft(me), step: 'contact', claim: true, name: venue.name, venueId: venue.id });
            router.push('biz.start');
          }}><Word align="middle" valign="middle">{t('again')}</Word></Block>
        ) : null}
        {owner && full && state === 'draft' ? (
          <>
            <Block tone="active" grow={0.8} onPress={() => go()}><Word align="middle" valign="middle">{t('finish')}</Word></Block>
            <Block tone={sure ? 'no' : 'block'} grow={0.4} disabled={remove.busy} onPress={() => (sure ? void remove.run({ venueId: venue.id, confirmName: venue.name }) : setSure(true))}><Word align="middle" valign="middle">{t(sure ? 'reallyRemove' : 'removeDraft')}</Word></Block>
          </>
        ) : null}
        {owner && full && state === 'pending' ? (
          <Line grow={0.7}>
            {full.done.photo ? null : <Block tone="card" onPress={(press) => router.push('biz.photos', {}, press)}><Word align="middle" valign="middle">{t('prepare')}</Word></Block>}
            {full.done.menu ? null : <Block tone="card" onPress={(press) => router.push('biz.menu', {}, press)}><Word align="middle" valign="middle">{t('prepareMenu')}</Word></Block>}
          </Line>
        ) : null}
        {state === 'you' ? <Block grow={0.5} onPress={() => void worlds.enter('guest')}><Word align="middle" valign="middle">{t('guest')}</Word></Block> : null}
      </Stack>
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

export function GoodNews({ venue, onDone }: { venue: BizVenueRef; onDone(): void }) {
  const t = useT(copy);
  const f = useFormat();
  useEffect(() => feel('bum'), []);
  return (
    <Screen tone="yes">
      <Stack>
        <Block tone="card" grow={2} className="st-joy">
          <Word align="middle" valign="middle" heading={1}>{t('onMap')}</Word>
          <Text align="middle">{t('onMapText', { name: venue.name })}</Text>
        </Block>
        <div style={{ display: 'flex', justifyContent: 'center', padding: 10 }}><Stamp hit size={140} date={f.date(new Date(data.serverNow()).toISOString(), 'short')}>{venue.name}</Stamp></div>
        <Block tone="number" grow={0.7} onPress={onDone}><Word align="middle" valign="middle">{t('letsGo')}</Word></Block>
      </Stack>
    </Screen>
  );
}
