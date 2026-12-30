/** What works now, as big coupons that fill as guests take them. Stories and events stand beside. */
import { Fragment, useRef, useState } from 'react';
import { data, useMutation, usePages, useQuery } from '../../api';
import type { BizOffer, BizStory } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Empty, Item, Line, List, Pair, Photo, Screen, Text, Toggle, toneFor, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble, useBiz, useWords } from '../lokal/common';
import { split } from '../lokal/Venue';
import { copy } from './copy';
import './oferty.css';

export default function Offers({ entryKey }: ScreenProps<'biz.offers'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const { venueId, venue, owner, error, old, again } = useBiz();
  const on = venueId !== '';
  const offers = useQuery('biz.offers.list', { venueId }, { enabled: on });
  const stories = useQuery('biz.stories.list', { venueId }, { enabled: on });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' }, { enabled: on });
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const pause = useMutation('biz.offers.setPaused');
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  if (error || offers.status === 'error') return <Screen left={t('title')}><Trouble error={error ?? offers.error} onAgain={() => (again(), void offers.refetch())} /></Screen>;
  if (!venue || !offers.data) return <Screen left={t('title')}><Wait blocks={[2.6, 0.7, 0.7, 1]} /></Screen>;

  const tone = toneFor(venueId);
  const standing = offers.data.filter(({ status }) => status === 'live' || status === 'paused' || status === 'sold_out');
  const waiting = offers.data.filter(({ status }) => status === 'draft' || status === 'scheduled');
  const ended = offers.data.filter(({ status }) => status === 'ended');
  const chosen = standing.find(({ id }) => id === open) ?? standing.find(({ status }) => status === 'live') ?? standing[0];
  const liveStory = stories.data?.find(({ live }) => live);
  const nextEvent = events.data?.items.find(({ cancelled }) => !cancelled);
  const now = data.serverNow();
  const edit = (offer: BizOffer) => () => router.push('biz.offer-edit', { offerId: offer.id });

  return (
    <Screen className="b-floor" scroll scrollRef={box} left={plan.data ? t('running', { used: plan.data.used.activeOffers, max: plan.data.limits.activeOffers }) : t('title')}>
      {old ? <Text kind="small" align="middle">{w.errors.offline.title}</Text> : null}
      {standing.map((offer) => (
        <Fragment key={offer.id}>
          <OfferBlock offer={offer} tone={tone} open={offer.id === chosen?.id} onOpen={() => setOpen(offer.id)} />
          {offer.id === chosen?.id && owner && offer.status !== 'sold_out' ? (
            <Toggle label={`${t('work')}: ${f.pick(offer.title)}`} height={64} value={offer.status === 'live'} disabled={pause.busy} on={split(t('on'))} off={split(t('off'))} onTone="yes" offTone="open"
              onChange={(live) => {
                // Paused, it stays open where it was.
                setOpen(offer.id);
                void pause.run({ venueId, offerId: offer.id, paused: !live });
              }} />
          ) : null}
        </Fragment>
      ))}
      {pause.error ? <Refused error={pause.error} /> : null}
      {!standing.length ? (
        <Empty height={280} title={w.empty.bizOffers.title}>{owner ? w.empty.bizOffers.body : t('staffEmpty')}</Empty>
      ) : null}
      {owner ? <Block tone="active" height={standing.length ? 96 : 120} pad="16px 22px" morph="offer-new" onPress={(press) => router.push('biz.offer-edit', {}, press)}><Word align="middle" valign="middle">{t('newOffer')}</Word></Block> : null}
      <Line height={150}>
        <Block tone="number" pad={liveStory?.photo ? 6 : '16px 18px'} morph="story-new" onPress={(press) => router.push('biz.story-new', {}, press)} label={t('story')}>
          {liveStory?.photo ? <Photo photo={liveStory.photo} radius={34} grow={2} /> : null}
          <div className={liveStory?.photo ? 'b-under' : 'b-only'}><Word align="middle" valign="middle">{t('story')}</Word></div>
        </Block>
        {owner ? (
          <Block tone="card" grow={1.2} pad="16px 18px" morph="event-new" onPress={(press) => router.push('biz.event-edit', {}, press)} label={t('event')}>
            <Word align="middle" valign="middle">{t('event')}</Word>
            {nextEvent ? <Text kind="small" align="middle" lines={1}>{f.date(nextEvent.startsAt, 'short')}</Text> : null}
          </Block>
        ) : null}
      </Line>
      {waiting.length ? <List title={t('waiting')}>{waiting.map((offer) => <Item key={offer.id} sub={w.offer[offer.status]} end={offer.cost ? f.points(offer.cost) : t('free')} onPress={edit(offer)}>{f.pick(offer.title) || w.offer.draft}</Item>)}</List> : null}
      {events.data?.items.length ? (
        <List title={t('events')}>
          {events.data.items.map((event) => <Item key={event.id} sub={event.cancelled ? t('cancelled') : f.moment(event.startsAt)} end={event.priceGrosze ? f.money(event.priceGrosze) : event.priceGrosze === 0 ? w.beside.freeEntry : undefined} {...(!event.cancelled && owner && { onPress: () => router.push('biz.event-edit', { eventId: event.id }) })}>{f.pick(event.title)}</Item>)}
        </List>
      ) : null}
      {stories.data?.length ? (
        <List title={t('stories')}>
          {stories.data.slice(0, all ? undefined : 3).map((story) => <Item key={story.id} start={<Photo photo={story.photo} size={44} shape="round" />} sub={lifeOf(story)} end={t('views', { count: story.views })} onPress={() => sheets.open('biz-story', { storyId: story.id })}>{f.pick(story.text) || t('story')}</Item>)}
        </List>
      ) : null}
      {stories.status === 'error' || events.status === 'error' ? <Text kind="small" align="middle">{w.errors.offline.title}</Text> : null}
      {ended.length || (stories.data?.length ?? 0) > 3 ? (
        all ? <List title={t('past')}>{ended.map((offer) => <Item key={offer.id} sub={t('used', { count: offer.used })} onPress={edit(offer)}>{f.pick(offer.title)}</Item>)}</List>
          : <Button tone="block" onPress={() => setAll(true)}>{t('past')}</Button>
      ) : null}
    </Screen>
  );

  function lifeOf(story: BizStory): string {
    return story.live ? t('leftTime', { time: f.duration(Math.max(1, Math.round((Date.parse(story.expiresAt) - now) / 60_000))) }) : t('over');
  }
}

/** The one that is open shows how much is gone; the others wait as strips with their name. */
function OfferBlock({ offer, tone, open, onOpen }: { offer: BizOffer; tone: ReturnType<typeof toneFor>; open: boolean; onOpen(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const part = offer.stock ? Math.min(1, offer.claimed / offer.stock) : 0;
  const cost = offer.cost ? f.points(offer.cost) : t('free');
  const taken = offer.stock === null ? t('takenFree', { count: offer.claimed }) : t('taken', { taken: f.number(offer.claimed), stock: f.number(offer.stock) });
  return (
    <Block tone={tone} height={open ? 252 : 78} tempo="choose" pad={0} morph={`offer-${offer.id}`} label={`${f.pick(offer.title)}. ${w.offer[offer.status]}. ${taken}. ${open ? t('change') : ''}`}
      onPress={(press) => (open ? router.push('biz.offer-edit', { offerId: offer.id }, press) : onOpen())}>
      <div className="b-offer" style={open ? undefined : { padding: '14px 22px' }}>
        <span className="b-fill" data-tone="tint" style={{ transform: `scaleY(${part})` }} />
        <Word valign="middle" heading={2}>{f.pick(offer.title)}</Word>
        {open ? <Pair kind="small" className="b-offer-foot"><span>{cost}</span><span>{taken}</span><span>{offer.status === 'live' ? t('used', { count: offer.used }) : w.offer[offer.status]}</span></Pair> : null}
      </div>
    </Block>
  );
}
