import { useEffect, useRef } from 'react';
import { data, useMutation, useQuery } from '../../api';
import type { AdminVenue } from '../../api/contract';
import { open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords, glossary } from '../../i18n/glossary';
import { Button, Item, Line, List, PageHead, Photo, say, Screen, SectionHead, Stat, Text, TextButton, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useStory } from '../dziennik/story';
import { Trouble } from '../ludzie/shared';
import { Lead } from '../parts';
import { copy } from './copy';
import { visit } from './visit';
import './lokale.css';

const back = () => router.back();

export default function Venue({ params: { venueId }, entryKey }: ScreenProps<'admin.venue'>) {
  const query = useQuery('admin.venues.get', { venueId });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  // Suspended or restored a moment ago: the change stands at the top.
  const status = query.data?.venue.status;
  const before = useRef(status);
  useEffect(() => {
    if (before.current && status && before.current !== status) box.current?.scrollTo({ top: 0 });
    before.current = status;
  }, [status]);
  if (query.status === 'loading') return <Screen onClose={back}><Wait blocks={[2.4, 0.7, [1, 1], 2]} /></Screen>;
  if (query.status === 'error' || !query.data) return <Screen onClose={back}><Trouble error={query.error} onAgain={query.refetch} /></Screen>;
  return <Screen scroll scrollRef={box} onClose={back} left={<span className="k-tag"><State of={query.data} /></span>}><Body of={query.data} /></Screen>;
}

function State({ of: { venue } }: { of: AdminVenue }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  if (venue.status === 'suspended') return <>{t('isSuspended')}</>;
  return <>{words.venue[venue.status === 'verified' && venue.hidden ? 'hidden' : venue.status].title}</>;
}

function Body({ of }: { of: AdminVenue }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = glossary[locale];
  const tell = useStory();
  const restore = useMutation('admin.venues.restore');
  const { venue, plan, owners, stands, history } = of;
  const now = data.serverNow();
  const cover = venue.photos[0] ?? venue.cover;
  const live = stands.filter(({ active }) => active);
  const lastTap = stands.map(({ lastTapAt }) => lastTapAt).filter((at) => at !== null).sort().at(-1);
  const planLine = !plan.until ? t('forever') : t(plan.by === 'trial' ? 'trial' : 'until', { when: f.date(plan.until) });
  const isPublic = venue.status === 'verified' && !venue.hidden;
  const bringBack = async () => {
    const done = await restore.run({ venueId: venue.id });
    if (done.ok) say(t('restored'));
    else if (done.error) say(errorWords(done.error, locale, (at) => f.moment(at)).title, { urgent: true });
  };
  return (
    <>
      {cover ? <div className="lo-photo" data-share="photo" data-morph={`venue-${venue.id}`}><Photo photo={cover} radius={20} /></div> : null}
      <PageHead bar={false} eyebrow={words.venueKinds[venue.kind]} title={venue.name} sub={venue.address} />

      {venue.status === 'suspended' ? (
        <>
          {venue.statement ? <div className="lo-said"><p className="k-eyebrow" data-acc="">{`${t('whySuspended')}: ${words.decisionReasons[venue.statement.reason]}`}</p><Text kind="body" read>{venue.statement.text}</Text></div> : null}
          <Button icon="undo" busy={restore.busy} onPress={() => void bringBack()}>{t('restore')}</Button>
        </>
      ) : null}
      {venue.status === 'pending' ? <Lead icon="box" title={t('decide')} onPress={() => router.select('admin.queue')} /> : null}

      <Line>
        <Stat icon="crown" name={t('plan')} value={words.plan[plan.plan].name} note={planLine} label={t('planChange', { plan: words.plan[plan.plan].name })} onPress={() => sheets.open('admin-plan', { venueId: venue.id })} />
        <Stat icon="stand" name={t('stands')} value={live.length} note={stands.length > live.length ? t('standsOff', { count: stands.length - live.length }) : lastTap ? t('lastTap', { when: f.relative(lastTap, { now }) }) : t('noTap')} />
      </Line>
      <Line>
        {isPublic ? <Button look="quiet" icon="eye" onPress={(press) => void visit({ name: 'guest.venue', params: { venueId: venue.id } }, venue.id, { origin: press.point })}>{t('asGuest')}</Button> : null}
        <Button look="quiet" icon="edit" onPress={(press) => void visit({ name: 'biz.card', params: {} }, venue.id, { venueId: venue.id, origin: press.point })}>{t('edit')}</Button>
      </Line>

      <List>
        {owners.length === 0 ? <Item icon="user" sub={t('unclaimedBody')}>{t('unclaimed')}</Item> : owners.map((owner) => (
          <Item key={owner.id} icon="user" sub={`${t('owner')}, ${owner.email}`} morph={`person-${owner.id}`} onPress={(press) => router.push('admin.person', { personId: owner.id }, press)}>{owner.name}</Item>
        ))}
        {venue.phone ? <Item icon="phone" sub={t('call')} onPress={() => void open.phone(venue.phone ?? '')}>{venue.phone}</Item> : <Item icon="phone">{t('noPhone')}</Item>}
        <Item icon="pin" sub={t('address')} onPress={() => void open.maps(venue.lat, venue.lng)}>{venue.address}</Item>
      </List>
      <SectionHead>{t('hours')}</SectionHead>
      <List label={t('hours')}>{f.week(venue.week).map(({ days, hours }) => <Item key={days} end={hours}>{days}</Item>)}</List>

      {history.length ? (
        <>
          <SectionHead aside={<TextButton onPress={() => router.push('admin.audit', { targetId: venue.id })}>{t('whole')}</TextButton>}>{t('history')}</SectionHead>
          <List label={t('history')}>
            {history.slice(0, 5).map((entry) => <Item key={entry.id} sub={`${entry.actor}, ${f.moment(entry.at, { now })}`}>{tell(entry).what}</Item>)}
          </List>
        </>
      ) : null}

      {venue.status === 'verified' ? <div className="lo-end"><Button look="quiet" onPress={() => router.push('admin.venue-suspend', { venueId: venue.id })}>{t('suspend')}</Button></div> : null}
    </>
  );
}
