/** "Oferty i relacje": the story maker on top, under it what guests can take now, with a switch on every coupon. */
import { useRef, useState } from 'react';
import { data, useMutation, usePages, useQuery } from '../../api';
import type { BizOffer, BizStory } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Item, List, PageHead, Photo, pressOf, Screen, SectionHead, Switch, TextButton, toneFor, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { dateTile } from '../../guest/miasto/rows';
import { Refused, Trouble, useBiz, useWords } from '../lokal/common';
import { Composer } from '../relacje/Composer';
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
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const head = <PageHead eyebrow={venue?.name ?? '\u00a0'} title={t('title')} />;

  if (error || offers.status === 'error') return <Screen scroll scrollRef={box}>{head}<Trouble error={error ?? offers.error} onAgain={() => (again(), void offers.refetch())} /></Screen>;
  if (!venue || !offers.data) return <Screen scroll scrollRef={box}>{head}<Wait blocks={[4, 1, 1]} /></Screen>;

  const standing = offers.data.filter(({ status }) => status === 'live' || status === 'paused' || status === 'sold_out');
  const waiting = offers.data.filter(({ status }) => status === 'draft' || status === 'scheduled');
  const ended = offers.data.filter(({ status }) => status === 'ended');
  const live = stories.data?.filter((story) => story.live) ?? [];
  const over = stories.data?.filter((story) => !story.live) ?? [];
  const now = data.serverNow();
  const edit = (offer: BizOffer) => () => router.push('biz.offer-edit', { offerId: offer.id });

  return (
    <Screen scroll scrollRef={box}>
      {head}
      {old ? <p className="b-hint">{w.errors.offline.title}</p> : null}
      <Composer />

      {live.length ? (
        <>
          <SectionHead live aside={String(live.length)}>{t('stories')}</SectionHead>
          <div className="o-stories k-rail">
            {live.map((story, i) => <StoryTile key={story.id} story={story} left={t('leftTime', { time: lifeOf(story) })} turn={i} />)}
          </div>
        </>
      ) : null}

      <SectionHead aside={plan.data ? t('running', { used: plan.data.used.activeOffers, max: plan.data.limits.activeOffers }) : undefined}>{t('offers')}</SectionHead>
      {standing.map((offer, i) => (
        <OfferRow key={offer.id} offer={offer} turn={i} owner={owner} busy={pause.busy} onLive={(next) => void pause.run({ venueId, offerId: offer.id, paused: !next })} />
      ))}
      {pause.error ? <Refused error={pause.error} /> : null}
      {!standing.length ? <Empty title={w.empty.bizOffers.title}>{owner ? w.empty.bizOffers.body : t('staffEmpty')}</Empty> : null}
      {owner ? <div data-morph="offer-new"><Button look="quiet" icon="plus" onPress={() => router.push('biz.offer-edit', {})}>{t('newOffer')}</Button></div> : null}
      {waiting.length ? <List title={t('waiting')}>{waiting.map((offer) => <Item key={offer.id} arrow sub={w.offer[offer.status]} end={offer.cost ? f.points(offer.cost) : t('free')} onPress={edit(offer)}>{f.pick(offer.title) || w.offer.draft}</Item>)}</List> : null}

      {owner || events.data?.items.length ? <SectionHead>{t('events')}</SectionHead> : null}
      {events.data?.items.length ? (
        <List label={t('events')}>
          {events.data.items.map((event) => {
            const day = dateTile(f, event.startsAt);
            return (
              <Item key={event.id} start={<span className="o-day" aria-hidden="true"><small>{day.month}</small><b>{day.day}</b></span>} sub={event.cancelled ? t('cancelled') : f.moment(event.startsAt)}
                end={event.priceGrosze ? f.money(event.priceGrosze) : event.priceGrosze === 0 ? w.beside.freeEntry : undefined} {...(!event.cancelled && owner && { onPress: () => router.push('biz.event-edit', { eventId: event.id }), arrow: true })}>{f.pick(event.title)}</Item>
            );
          })}
        </List>
      ) : null}
      {owner ? <div data-morph="event-new"><Button look="quiet" icon="plus" onPress={() => router.push('biz.event-edit', {})}>{t('newEvent')}</Button></div> : null}
      {stories.status === 'error' || events.status === 'error' ? <p className="b-hint b-mid">{w.errors.offline.title}</p> : null}

      {ended.length || over.length ? (
        all ? (
          <div className="b-hug k-rise">
            {ended.length ? <List title={t('past')}>{ended.map((offer) => <Item key={offer.id} arrow sub={t('used', { count: offer.used })} onPress={edit(offer)}>{f.pick(offer.title)}</Item>)}</List> : null}
            {over.length ? <List title={t('pastStories')}>{over.map((story) => <Item key={story.id} start={<Photo photo={story.photo} size={44} shape="soft" />} sub={t('views', { count: story.views })} onPress={() => sheets.open('biz-story', { storyId: story.id })}>{f.pick(story.text) || t('story')}</Item>)}</List> : null}
          </div>
        ) : <div className="b-center"><TextButton onPress={() => setAll(true)}>{t('past')}</TextButton></div>
      ) : null}
    </Screen>
  );

  function lifeOf(story: BizStory): string {
    return f.duration(Math.max(1, Math.round((Date.parse(story.expiresAt) - now) / 60_000)));
  }
}

function StoryTile({ story, left, turn }: { story: BizStory; left: string; turn: number }) {
  const t = useT(copy);
  const f = useFormat();
  const { venueId } = useBiz();
  const text = f.pick(story.text);
  return (
    <button type="button" className="o-story k-rise" data-press="" data-tone={toneFor(venueId)} data-photo={story.photo ? '' : undefined} style={{ '--turn': turn } as object}
      aria-label={[text || t('story'), left, t('views', { count: story.views })].join('. ')} onClick={() => (feel('dotyk'), sheets.open('biz-story', { storyId: story.id }))}>
      {story.photo ? <Photo photo={story.photo} /> : null}
      <span><b>{text || t('story')}</b><small>{left}</small></span>
    </button>
  );
}

/** A coupon that stands: its name, what it costs, how many are gone. The switch pauses it, the rest opens it. */
function OfferRow({ offer, turn, owner, busy, onLive }: { offer: BizOffer; turn: number; owner: boolean; busy: boolean; onLive(live: boolean): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const title = f.pick(offer.title);
  const part = offer.stock ? Math.min(1, offer.claimed / offer.stock) : 0;
  const taken = offer.stock === null ? t('takenFree', { count: offer.claimed }) : t('taken', { taken: f.number(offer.claimed), stock: f.number(offer.stock) });
  return (
    <div className="o-offer k-rise" data-morph={`offer-${offer.id}`} data-off={offer.status === 'live' ? undefined : ''} style={{ '--turn': turn } as object}>
      <button type="button" className="o-offer-open" data-press="" aria-label={`${title}. ${w.offer[offer.status]}. ${taken}. ${t('change')}`}
        onClick={(event) => (feel('ugiecie'), router.push('biz.offer-edit', { offerId: offer.id }, pressOf(event, event.currentTarget.parentElement ?? event.currentTarget, `offer-${offer.id}`)))}>
        <b>{title}</b>
        <span className="o-offer-data"><span>{offer.cost ? f.points(offer.cost) : t('free')}</span><span>{taken}</span><span>{t('used', { count: offer.used })}</span></span>
        <span className="o-offer-state">{w.offer[offer.status]}</span>
        {offer.stock ? <i className="o-offer-part" aria-hidden="true"><i style={{ transform: `scaleX(${part})` }} /></i> : null}
      </button>
      {owner && offer.status !== 'sold_out' ? <Switch label={`${t('work')}: ${title}`} value={offer.status === 'live'} disabled={busy} onChange={onLive} /> : null}
    </div>
  );
}
