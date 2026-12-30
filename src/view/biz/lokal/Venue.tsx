/** "Lokal": the page as a guest sees it. Every part of it opens where it is changed. */
import { useRef } from 'react';
import { useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, Item, Line, List, Pair, Photo, say, Screen, Stack, Text, TextButton, Toggle, toneFor, Wait, Word, type Press } from '../../kit';
import { router, useScroll, worlds } from '../../shell/app';
import { hasScreen, type RouteName, type ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Refused, Trouble, useBiz, useWords } from './common';

export default function Venue({ entryKey }: ScreenProps<'biz.venue'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const { venueId, venue, owner, zone, error, old, again } = useBiz();
  const mine = useQuery('biz.venues.mine');
  const page = useQuery('venues.get', { venueId }, { enabled: venue !== undefined });
  const menu = useQuery('biz.menu.get', { venueId }, { enabled: venue !== undefined });
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const show = useMutation('biz.venue.update');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  if (error) return <Screen left={w.tabs.biz.venue}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen left={w.tabs.biz.venue}><Wait blocks={[3.4, 1, 1]} /></Screen>;

  const tone = toneFor(venue.id);
  const go = (name: 'biz.card' | 'biz.photos' | 'biz.menu' | 'biz.hours' | 'biz.reviews') => (press: Press) => router.push(name, {}, press);
  const rating = page.data?.rating ?? null;
  const dishes = menu.data?.reduce((sum, { items }) => sum + items.length, 0) ?? null;
  const seen = venue.status === 'verified' && !venue.hidden;
  const state = venue.hidden && venue.status === 'verified' ? w.venue.hidden : w.venue[venue.status];
  const pending = venue.pendingChange;
  const others = mine.data?.filter(({ id }) => id !== venue.id) ?? [];
  const open: { name: RouteName; label: string; end?: string }[] = [
    ...(owner ? [{ name: 'biz.plan' as const, label: w.terms.plan, end: w.plan[plan.data?.plan ?? venue.plan].name }, { name: 'biz.stands' as const, label: t('stands') }] : []),
    { name: 'biz.team', label: t('team') },
    { name: 'biz.settings', label: t('settings') },
  ];

  return (
    <Screen className="b-floor" scroll scrollRef={box} left={venue.open.why === 'no_hours' ? w.venueKinds[venue.kind] : f.open(venue.open, { timeZone: zone })} right={hasScreen('guest.venue') ? <TextButton onPress={() => router.push('biz.preview')}>{t('guestEyes')}</TextButton> : undefined}>
      {old ? <Text kind="small" align="middle">{t('oldData')}</Text> : null}
      {!seen ? (
        <Block tone="open" grow={0} pad="16px 20px" {...((venue.status === 'draft' || venue.status === 'rejected') && owner && { onPress: () => router.push('biz.start') })}>
          <div className="b-hug" data-test="status">
            <Text kind="row">{state.title}</Text>
            <Text kind="small">{state.body}</Text>
            {venue.statement ? <Text kind="small">{venue.statement.text || w.decisionReasons[venue.statement.reason]}</Text> : null}
          </div>
        </Block>
      ) : null}
      {venue.hidden && owner ? (
        <Toggle label={t('visibility')} value={false} on={split(t('visible'))} off={split(t('hiddenNow'))} onChange={() => void show.run({ venueId, patch: { hidden: false } })} disabled={show.busy} />
      ) : null}
      {show.error ? <Refused error={show.error} /> : null}

      <Stack height={556}>
        <Block tone={tone} grow={1.05} morph="biz-card" onPress={go('biz.card')} pad="14px 18px 16px" label={`${venue.name}. ${t('card')}`}>
          <Word heading={1} valign="middle">{venue.name}</Word>
          <Text kind="small" lines={2} style={{ paddingTop: 6 }}>{f.pick(venue.tagline) || t('addAbout')}</Text>
        </Block>
        <Block tone={tone} grow={1.7} pad={venue.photos.length ? 6 : 20} morph="biz-photos" onPress={go('biz.photos')} label={`${t('photosTitle')}, ${t('photos', { count: venue.photos.length })}`}>
          {venue.photos.length ? (
            <Line style={{ flex: 1 }}>
              <Photo photo={venue.photos[0]} grow={3} radius={38} />
              {venue.photos.length > 1 ? (
                <Stack grow={1}>
                  {venue.photos.slice(1, 4).map((photo) => <Photo key={photo.id} photo={photo} radius={24} />)}
                </Stack>
              ) : null}
            </Line>
          ) : <Word align="middle" valign="middle">{t('addPhoto')}</Word>}
        </Block>
        <Line grow={1.15}>
          <Block tone={tone} morph="biz-menu" onPress={go('biz.menu')} pad="16px 18px" grow={1.15}>
            <Word valign="middle">{dishes === 0 ? t('addMenu') : t('menu')}</Word>
            {dishes ? <Text kind="small">{f.number(dishes)}</Text> : null}
          </Block>
          <Block tone={tone} morph="biz-hours" onPress={go('biz.hours')} pad="16px 18px" label={`${t('hours')}, ${f.open(venue.open, { timeZone: zone })}`}>
            <Word valign="middle">{hoursWord()}</Word>
            <Text kind="small">{t('hours')}</Text>
          </Block>
        </Line>
        <Block tone="card" grow={0.78} morph="biz-reviews" onPress={go('biz.reviews')} pad="12px 20px" label={rating ? `${f.number(rating.average)}, ${t('reviews', { count: rating.count })}` : t('noReviews')}>
          {rating ? (
            <div style={{ flex: 1, display: 'flex', gap: 14, alignItems: 'center' }}>
              <Word valign="middle" lines={1}>{f.number(rating.average)}</Word>
              <Text align="end" style={{ flex: 'none' }}>{t('reviews', { count: rating.count })}</Text>
            </div>
          ) : <Word align="middle" valign="middle">{t('noReviews')}</Word>}
        </Block>
      </Stack>

      {pending ? (
        <Block tone="open" grow={0} pad="16px 20px">
          <div className="b-hug" data-test="pending">
            {pending.name ? <Text kind="small">{t('pendingName', { name: pending.name })}</Text> : null}
            {pending.address ? <Text kind="small">{t('pendingAddress', { address: pending.address })}</Text> : null}
            {!pending.name && !pending.address ? <Text kind="small">{t('pendingPin')}</Text> : null}
          </div>
        </Block>
      ) : null}

      <Block tone="number" height={118} morph="biz-results" onPress={(press) => router.push('biz.results', {}, press)} pad="16px 22px"><Word valign="middle">{t('results')}</Word></Block>
      <List>
        {open.map(({ name, label, end }) => <Item key={name} onPress={() => router.push(name as 'biz.team')} end={end}>{label}</Item>)}
        <Item onPress={() => void worlds.enter('guest')}>{t('toCity')}</Item>
      </List>
      {others.length ? (
        <List title={t('others')}>
          {others.map((one) => (
            <Item
              key={one.id}
              sub={one.access === 'active' ? w.role[one.role] : one.access === 'waiting' ? t('waiting') : t('refused')}
              start={<Photo photo={one.cover} size={44} shape="round" />}
              {...(one.access === 'active' && { onPress: () => { worlds.setVenue(one.id); box.current?.scrollTo({ top: 0 }); say(t('switched', { name: one.name })); } })}
            >
              {one.name}
            </Item>
          ))}
        </List>
      ) : null}
      {owner ? null : <Pair kind="note"><span className="b-note">{t('ownerOnly')}</span></Pair>}
    </Screen>
  );

  /** "20:00" says more than the word "Godziny". */
  function hoursWord(): string {
    if (!venue || venue.open.why === 'no_hours') return t('addHours');
    const { open: isOpen, closesAt, opensAt } = venue.open;
    if (isOpen && !closesAt) return '24 h';
    const at = isOpen ? closesAt : opensAt;
    return at ? f.time(at, { timeZone: zone }) : t('closed');
  }
}

export function split(words: string): readonly [string, string] {
  const [now = '', other = ''] = words.split('|');
  return [now, other];
}
