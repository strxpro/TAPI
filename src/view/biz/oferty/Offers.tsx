/** „Oferty”: how many coupons came back today, then every coupon in its own colour with a switch, stories, events and what was given lately. */
import { useRef, useState } from 'react';
import { data, describeError, useMutation, usePages, useQuery, useSession } from '../../api';
import type { BizOffer, BizStory } from '../../api/contract';
import { PLANS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, Item, List, Photo, pressOf, say, Switch, TextButton, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { dateTile } from '../../guest/miasto/rows';
import { Big, HUE, Part, Sun } from '../dzis/Sun';
import { Trouble, useBiz, useWords } from '../lokal/common';
import { Recent } from '../odbierz/Recent';
import { copy } from './copy';
import { REWARD_HUE, Sign, useWho } from './parts';
import { audienceOf } from './state';
import './oferty.css';

export default function Offers({ entryKey }: ScreenProps<'biz.offers'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const { venueId, venue, owner, error, old, again } = useBiz();
  const stories = useSession()?.flags.stories ?? true;
  const on = venueId !== '';
  const offers = useQuery('biz.offers.list', { venueId }, { enabled: on });
  const told = useQuery('biz.stories.list', { venueId }, { enabled: on });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' }, { enabled: on });
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const today = useQuery('biz.today.get', { venueId }, { enabled: on });
  const pause = useMutation('biz.offers.setPaused', { onError: (cause) => (feel('odmowa'), say(describeError(cause).title, { urgent: true })) });
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const frame = { name: t('offers'), help: 'biz.offers', scrollRef: box } as const;

  if (error || offers.status === 'error') return <Sun {...frame} top={<Trouble error={error ?? offers.error} onAgain={() => (again(), void offers.refetch())} />} />;
  if (!venue || !offers.data) return <Sun {...frame} top={<Wait blocks={[2, 1, 1]} />} />;

  const standing = offers.data.filter(({ status }) => status === 'live' || status === 'paused' || status === 'sold_out');
  const waiting = offers.data.filter(({ status }) => status === 'draft' || status === 'scheduled');
  const ended = offers.data.filter(({ status }) => status === 'ended');
  const live = told.data?.filter((story) => story.live) ?? [];
  const over = told.data?.filter((story) => !story.live) ?? [];
  const now = data.serverNow();
  const edit = (offer: BizOffer) => () => router.push('biz.offer-edit', { offerId: offer.id });
  const coupons = today.data?.coupons;
  const shut = venue.status !== 'verified' ? t('state') : PLANS[venue.plan].liveStories === 0 ? t('storyProText') : null;
  /** A coupon already in somebody's hand still works: the staff should know it before the guest shows it. */
  const turn = async (offer: BizOffer, next: boolean) => {
    const done = await pause.run({ venueId, offerId: offer.id, paused: !next });
    if (done.ok && !next && (offer.out?.count ?? 0) > 0) say(t('keepTaken'));
  };
  const add = owner ? <div data-morph="offer-new"><Button icon="plus" onPress={() => router.push('biz.offer-edit', {})}>{t('newOffer')}</Button></div> : null;

  return (
    <Sun
      {...frame}
      top={
        <div className="of-top">
          {old ? <p className="su-note">{w.errors.offline.title}</p> : null}
          {standing.length ? (
            coupons ? <Big value={coupons.used} unit={t('todayUsed', { count: coupons.used })} share={0.62} note={t('todayMore', { claimed: coupons.claimed ?? 0, active: coupons.active })} />
              : today.status === 'error' ? null : <Wait blocks={[1.6]} />
          ) : <div className="of-none"><h2>{w.empty.bizOffers.title}</h2><p>{owner ? w.empty.bizOffers.body : t('staffEmpty')}</p></div>}
          {add}
        </div>
      }
    >
      {standing.length ? (
        <Part title={t('offers')} aside={plan.data ? t('running', { used: plan.data.used.activeOffers, max: plan.data.limits.activeOffers }) : undefined}>
          {standing.map((offer, i) => <OfferCard key={offer.id} offer={offer} turn={i} owner={owner} busy={pause.busy} onLive={(next) => void turn(offer, next)} />)}
        </Part>
      ) : null}
      {waiting.length ? <Part title={t('waiting')}><div className="su-list"><List>{waiting.map((offer) => <Item key={offer.id} arrow sub={w.offer[offer.status]} end={offer.cost ? f.points(offer.cost) : t('free')} onPress={edit(offer)}>{f.pick(offer.title) || w.offer.draft}</Item>)}</List></div></Part> : null}

      {stories ? (
        <Part title={t('stories')}>
          {shut !== null ? (
            <div className="of-shut" {...barwa(HUE.stories)}>
              <h3>{venue.status === 'verified' ? t('storyPro') : t('stories')}</h3>
              <p>{shut}</p>
              {owner && venue.status === 'verified' ? <Button onPress={() => router.push('biz.plan')}>{t('plans')}</Button> : null}
            </div>
          ) : (
            <div className="of-stories k-rail">
              <button type="button" className="of-story" data-add="" data-press="" data-morph="story-new" {...barwa(HUE.stories)} onPointerDown={() => feel('dotyk')} onClick={(event) => router.push('biz.story-new', {}, pressOf(event, event.currentTarget, 'story-new'))}>
                <span><Icon name="plus" size={40} weight={2.6} /></span><b>{t('addStory')}</b>
              </button>
              {live.map((story, i) => <StoryTile key={story.id} story={story} left={t('leftTime', { time: lifeOf(story) })} turn={i} />)}
            </div>
          )}
        </Part>
      ) : null}

      {owner || events.data?.items.length ? (
        <Part title={t('events')}>
          {events.data?.items.length ? (
            <div className="su-list">
              <List label={t('events')}>
                {events.data.items.map((event) => {
                  const day = dateTile(f, event.startsAt);
                  return (
                    <Item key={event.id} start={<span className="of-day" aria-hidden="true" {...barwa(HUE.events)}><small>{day.month}</small><b>{day.day}</b></span>} sub={event.cancelled ? t('cancelled') : f.moment(event.startsAt)}
                      end={event.priceGrosze ? f.money(event.priceGrosze) : event.priceGrosze === 0 ? w.beside.freeEntry : undefined} {...(!event.cancelled && owner && { onPress: () => router.push('biz.event-edit', { eventId: event.id }), arrow: true })}>{f.pick(event.title)}</Item>
                  );
                })}
              </List>
            </div>
          ) : null}
          {owner ? <div data-morph="event-new"><Button look="soft" icon="plus" onPress={() => router.push('biz.event-edit', {})}>{t('newEvent')}</Button></div> : null}
        </Part>
      ) : null}
      {told.status === 'error' || events.status === 'error' ? <p className="su-text">{w.errors.offline.title}</p> : null}
      <Recent venueId={venueId} most={4} />

      {ended.length || over.length ? (
        all ? (
          <div className="of-past k-rise">
            {ended.length ? <Part title={t('past')}><div className="su-list"><List>{ended.map((offer) => <Item key={offer.id} arrow sub={t('used', { count: offer.used })} onPress={edit(offer)}>{f.pick(offer.title)}</Item>)}</List></div></Part> : null}
            {over.length ? <Part title={t('pastStories')}><div className="su-list"><List>{over.map((story) => <Item key={story.id} start={<Photo photo={story.photo} size={44} shape="soft" />} sub={t('views', { count: story.views })} onPress={() => sheets.open('biz-story', { storyId: story.id })}>{f.pick(story.text) || t('story')}</Item>)}</List></div></Part> : null}
          </div>
        ) : <div className="b-center"><TextButton onPress={() => setAll(true)}>{t('past')}</TextButton></div>
      ) : null}
    </Sun>
  );

  function lifeOf(story: BizStory): string {
    return f.duration(Math.max(1, Math.round((Date.parse(story.expiresAt) - now) / 60_000)));
  }
}

function StoryTile({ story, left, turn }: { story: BizStory; left: string; turn: number }) {
  const t = useT(copy);
  const f = useFormat();
  const text = f.pick(story.text);
  return (
    <button type="button" className="of-story k-rise" data-press="" data-photo={story.photo ? '' : undefined} {...barwa(HUE.stories)} style={{ '--turn': turn } as object}
      aria-label={[text || t('story'), left, t('views', { count: story.views })].join('. ')} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-story', { storyId: story.id })}>
      <span>{story.photo ? <Photo photo={story.photo} /> : <i>{text}</i>}</span>
      <b>{story.photo && text ? text : t('views', { count: story.views })}</b><small>{left}</small>
    </button>
  );
}

/** A coupon that stands, in the colour of what it gives. What is already taken fills it from the left. The switch pauses it, the rest opens it. */
function OfferCard({ offer, turn, owner, busy, onLive }: { offer: BizOffer; turn: number; owner: boolean; busy: boolean; onLive(live: boolean): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const who = useWho();
  const title = f.pick(offer.title);
  const part = offer.stock ? Math.min(1, offer.claimed / offer.stock) : 0;
  const taken = offer.stock === null ? t('takenFree', { count: offer.claimed }) : t('taken', { taken: f.number(offer.claimed), stock: f.number(offer.stock) });
  return (
    <div className="of-card k-rise" data-morph={`offer-${offer.id}`} data-off={offer.status === 'live' ? undefined : ''} style={{ '--turn': Math.min(turn, 6) } as object} {...barwa(REWARD_HUE[offer.reward.type])}>
      {part ? <i className="of-part" aria-hidden="true" style={{ transform: `scaleX(${part})` }} /> : null}
      <button type="button" className="of-open" data-press="" aria-label={`${title}. ${w.offer[offer.status]}. ${taken}. ${t('change')}`} onPointerDown={() => feel('dotyk')}
        onClick={(event) => router.push('biz.offer-edit', { offerId: offer.id }, pressOf(event, event.currentTarget.parentElement ?? event.currentTarget, `offer-${offer.id}`))}>
        <Sign reward={offer.reward} />
        <b className="of-name">{title}</b>
        <span className="of-who">{offer.status === 'live' ? who(audienceOf(offer), offer.cost) : w.offer[offer.status]}</span>
        <span className="of-data"><span>{taken}</span><span>{t('used', { count: offer.used })}</span></span>
        {offer.daily ? <span className="of-data"><span>{t('surpriseShort', { today: f.number(offer.dailyOut?.today ?? 0), daily: f.number(offer.daily) })}</span></span> : null}
      </button>
      {owner && offer.status !== 'sold_out' ? <span className="of-switch"><Switch label={`${t('work')}: ${title}`} value={offer.status === 'live'} disabled={busy} onChange={onLive} /></span> : null}
    </div>
  );
}
