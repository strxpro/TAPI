import { useEffect, useRef } from 'react';
import { data, useMutation, useQuery } from '../../api';
import type { AdminVenue } from '../../api/contract';
import { open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords, glossary } from '../../i18n/glossary';
import { Block, Item, Line, List, Photo, say, Screen, Text, toneFor, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useStory } from '../dziennik/story';
import { Trouble } from '../ludzie/shared';
import { copy } from './copy';
import { visit } from './visit';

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
  if (query.status === 'loading') return <Screen onClose={back}><Wait blocks={[2.4, 1, [1, 1], 1.4]} /></Screen>;
  if (query.status === 'error' || !query.data) return <Screen onClose={back}><Trouble error={query.error} onAgain={query.refetch} /></Screen>;
  return <Screen scroll scrollRef={box} onClose={back} left={<State of={query.data} />}><Body of={query.data} /></Screen>;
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
      <Block tone={toneFor(venue.id)} height={cover ? 372 : 236} pad={cover ? '8px 8px 18px' : '22px 24px 18px'} morph={`venue-${venue.id}`}>
        {cover ? <Photo photo={cover} radius={38} grow={1.5} /> : null}
        <div style={{ flex: '1 1 0', minHeight: 0, display: 'flex', margin: cover ? '10px 14px 4px' : 0 }}><Word heading={1} valign="middle">{venue.name}</Word></div>
        <Text kind="small" style={cover ? { margin: '0 14px' } : {}}>{`${words.venueKinds[venue.kind]}, ${venue.address}`}</Text>
      </Block>

      {venue.status === 'suspended' ? (
        <>
          {venue.statement ? <Block tone="no" grow={0} pad="18px 22px"><Text kind="note">{`${t('whySuspended')}: ${words.decisionReasons[venue.statement.reason]}`}</Text><Text kind="body" read>{venue.statement.text}</Text></Block> : null}
          <Block tone="yes" height={104} disabled={restore.busy} pad="18px 24px" onPress={() => void bringBack()}><Word align="middle" valign="middle">{t('restore')}</Word></Block>
        </>
      ) : null}
      {venue.status === 'pending' ? <Block tone="open" height={104} pad="18px 24px" onPress={() => router.select('admin.queue')}><Word valign="middle" align="middle">{t('decide')}</Word></Block> : null}

      <Line height={164}>
        <Block tone={plan.plan === 'base' ? 'block' : 'lime'} grow={1.25} pad="18px 22px" morph={`plan-${venue.id}`} label={t('planChange', { plan: words.plan[plan.plan].name })} onPress={() => sheets.open('admin-plan', { venueId: venue.id })}>
          <Word valign="middle" style={{ marginBottom: 8 }}>{words.plan[plan.plan].name}</Word>
          <Text kind="small">{planLine}</Text>
        </Block>
        <Block tone="number" pad="18px 20px">
          <Word valign="middle" style={{ marginBottom: 8 }}>{String(live.length)}</Word>
          <Text kind="small">{t('stands')}</Text>
          {stands.length > live.length ? <Text kind="note">{t('standsOff', { count: stands.length - live.length })}</Text> : null}
        </Block>
      </Line>
      <Line height={84}>
        {isPublic ? <Block tone="flip" grow={1.5} pad="16px 18px" onPress={(press) => void visit({ name: 'guest.venue', params: { venueId: venue.id } }, venue.id, { origin: press.point })}><Word valign="middle" align="middle">{t('asGuest')}</Word></Block> : null}
        <Block tone="block" pad="16px 18px" onPress={(press) => void visit({ name: 'biz.card', params: {} }, venue.id, { venueId: venue.id, origin: press.point })}><Word valign="middle" align="middle">{t('edit')}</Word></Block>
      </Line>

      <List>
        {owners.length === 0 ? <Item sub={t('unclaimedBody')}>{t('unclaimed')}</Item> : owners.map((owner) => (
          <Item key={owner.id} sub={`${t('owner')}, ${owner.email}`} end={t('show')} morph={`person-${owner.id}`} onPress={(press) => router.push('admin.person', { personId: owner.id }, press)}>{owner.name}</Item>
        ))}
        {venue.phone ? <Item sub={t('phone')} end={t('call')} onPress={() => void open.phone(venue.phone ?? '')}>{venue.phone}</Item> : <Item sub={t('phone')}>{t('noPhone')}</Item>}
        <Item sub={t('address')} end={t('show')} onPress={() => void open.maps(venue.lat, venue.lng)}>{venue.address}</Item>
        <Item>{lastTap ? t('lastTap', { when: f.moment(lastTap, { now }) }) : t('noTap')}</Item>
        {f.week(venue.week).map(({ days, hours }) => <Item key={days} end={hours}>{days}</Item>)}
      </List>

      {history.length ? (
        <List title={t('history')} aside={<button type="button" className="k-textbutton" data-press="" onClick={() => router.push('admin.audit', { targetId: venue.id })}>{t('whole')}</button>}>
          {history.slice(0, 5).map((entry) => {
            const story = tell(entry);
            return <Item key={entry.id} sub={`${entry.actor}, ${f.moment(entry.at, { now })}`}>{story.what}</Item>;
          })}
        </List>
      ) : null}

      {venue.status === 'verified' ? (
        <Block tone="no" height={96} pad="18px 24px" morph={`suspend-${venue.id}`} onPress={(press) => router.push('admin.venue-suspend', { venueId: venue.id }, press)}><Word align="middle" valign="middle">{t('suspend')}</Word></Block>
      ) : null}
    </>
  );
}
