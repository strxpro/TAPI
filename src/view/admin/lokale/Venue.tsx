import { useEffect, useRef, type Ref } from 'react';
import { data, useMutation, useQuery } from '../../api';
import type { AdminVenue, Id } from '../../api/contract';
import { Part, Tile, Tiles, Way } from '../../biz/dzis/Sun';
import { leftOf, PLAN_HUE } from '../../biz/plan/left';
import { Ring } from '../../biz/plan/Ring';
import { open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords, glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Item, KIND_ICON, Line, List, Photo, pinPath, PinShape, say, SectionHead, TextButton, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { useStory } from '../dziennik/story';
import { Trouble } from '../ludzie/shared';
import { Desk } from '../parts';
import { usePlanWords } from '../PlanMark';
import { copy } from './copy';
import { visit } from './visit';
import './lokale.css';

const back = () => router.back();
/** The window of TAPI: the place stands in a pin. */
const PIN_CUT = { clipPath: `path('${pinPath(132)}')` };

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
  if (query.status === 'loading') return <Desk name="" onClose={back} top={<Wait blocks={[2.4, 0.7, [1, 1], 2]} />} />;
  if (query.status === 'error' || !query.data) return <Desk name="" onClose={back} top={<div className="su-card"><Trouble error={query.error} onAgain={query.refetch} height={330} /></div>} />;
  return <Body of={query.data} box={box} />;
}

function State({ of: { venue } }: { of: AdminVenue }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  if (venue.status === 'suspended') return <>{t('isSuspended')}</>;
  return <>{words.venue[venue.status === 'verified' && venue.hidden ? 'hidden' : venue.status].title}</>;
}

function Body({ of, box }: { of: AdminVenue; box: Ref<HTMLDivElement> }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = glossary[locale];
  const tell = useStory();
  const ends = usePlanWords();
  const restore = useMutation('admin.venues.restore');
  const { venue, plan, owners, stands, history } = of;
  const now = data.serverNow();
  const cover = venue.photos[0] ?? venue.cover;
  const live = stands.filter(({ active }) => active);
  const lastTap = stands.map(({ lastTapAt }) => lastTapAt).filter((at) => at !== null).sort().at(-1);
  const left = leftOf(plan, now);
  const isPublic = venue.status === 'verified' && !venue.hidden;
  const bringBack = async () => {
    const done = await restore.run({ venueId: venue.id });
    if (done.ok) say(t('restored'));
    else if (done.error) say(errorWords(done.error, locale, (at) => f.moment(at)).title, { urgent: true });
  };
  return (
    <Desk
      name={<b className="lo-state"><State of={of} /></b>}
      onClose={back}
      scrollRef={box}
      top={
        <>
          <div className="lo-head" data-morph={`venue-${venue.id}`}>
            {cover ? <span className="lo-pin" data-share="photo" style={PIN_CUT}><Photo photo={cover} /></span> : <span className="lo-pin lo-pin-none"><PinShape size={132} /><Icon name={KIND_ICON[venue.kind]} size={46} weight={2} /></span>}
            <div className="lo-name"><h1>{venue.name}</h1><p>{words.venueKinds[venue.kind]}</p></div>
          </div>
          <button type="button" className="pm-big" data-press="" aria-label={[t('planChange', { plan: plan.plan.toUpperCase() }), ends(plan)].filter(Boolean).join(', ')} {...barwa(PLAN_HUE[plan.plan])} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('admin-plan', { venueId: venue.id })}>
            <i aria-hidden="true"><Ring size={64} by={plan.by} left={left} /><b>{left ? left.days : <Icon name="check" size={24} weight={3} />}</b></i>
            <span><b>{plan.plan.toUpperCase()}</b><small>{ends(plan) || t('forever')}</small></span>
            <Icon name="edit" size={20} weight={2.4} />
          </button>
          {venue.status === 'suspended' ? (
            <div className="lo-said">
              {venue.statement ? <><b>{`${t('whySuspended')}: ${words.decisionReasons[venue.statement.reason]}`}</b><p>{venue.statement.text}</p></> : null}
              <Button icon="undo" busy={restore.busy} onPress={() => void bringBack()}>{t('restore')}</Button>
            </div>
          ) : null}
          {venue.status === 'pending' ? <Way card icon="box" onPress={() => router.select('admin.queue')}>{t('decide')}</Way> : null}
          <Line>
            {isPublic ? <Button look="soft" icon="eye" onPress={(press) => void visit({ name: 'guest.venue', params: { venueId: venue.id } }, venue.id, { origin: press.point })}>{t('asGuest')}</Button> : null}
            <Button icon="edit" onPress={(press) => void visit({ name: 'biz.card', params: {} }, venue.id, { venueId: venue.id, origin: press.point })}>{t('edit')}</Button>
          </Line>
        </>
      }
    >
      {venue.listed ? <Listed venueId={venue.id} /> : null}
      <Tiles>
        <Tile wide hue={92} value={live.length} name={t('stands')} icon="stand" note={stands.length > live.length ? t('standsOff', { count: stands.length - live.length }) : lastTap ? t('lastTap', { when: f.relative(lastTap, { now }) }) : t('noTap')} />
      </Tiles>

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

      {venue.status === 'verified' ? <div className="lo-end"><Button look="soft" onPress={() => router.push('admin.venue-suspend', { venueId: venue.id })}>{t('suspend')}</Button></div> : null}
    </Desk>
  );
}

/** When it was compared with its source, where that is, and one touch for „everything is still right”. */
function Listed({ venueId }: { venueId: Id }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const listing = useQuery('venues.get', { venueId }).data?.listing;
  const check = useMutation('admin.venues.checked');
  if (!listing) return null;
  const isToday = f.daysAway(`${listing.checkedOn}T12:00:00Z`, { now: data.serverNow() }) === 0;
  const right = async () => {
    const done = await check.run({ venueId });
    if (done.ok) say(t('didCheck'));
    else if (done.error) say(errorWords(done.error, locale, (at) => f.moment(at)).title, { urgent: true });
  };
  return (
    <Part title={t('fromList')} aside={f.date(listing.checkedOn, 'short')}>
      <div className="ap-rows">
        {listing.sources.map(({ name, url }) => <Way key={url} icon="globe" sub={t('sources')} onPress={() => void open.url(url)}>{name}</Way>)}
      </div>
      {isToday ? <p className="su-text">{t('didCheck')}</p> : <Button look="full" icon="check" busy={check.busy} onPress={() => void right()}>{t('checkedNow')}</Button>}
    </Part>
  );
}
