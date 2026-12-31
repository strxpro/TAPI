/** „Profil”: the place as its guests meet it, big, and under it one field of colour for each thing that can be changed. */
import { useRef, useState } from 'react';
import { data, useMutation, usePages, useQuery } from '../../api';
import { SITE, type BizVenue, type Review } from '../../api/contract';
import { boot, share } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, Item, List, Nazwa, Okno, Photo, pressOf, say, SwitchRow, toneFor, Wait, ZnakLokalu, type IconName, type Press } from '../../kit';
import { router, sheets, useScroll, worlds } from '../../shell/app';
import type { RouteName, ScreenProps } from '../../shell/routes';
import { barwa, type Barwa } from '../../theme';
import { HUE, Part, Sun, Tile, Tiles, Way } from '../dzis/Sun';
import { copy } from './copy';
import { profil } from './profil';
import { Refused, Trouble, useBiz, useWords, type Biz } from './common';
import './venue.css';

export default function Venue({ entryKey }: ScreenProps<'biz.venue'>) {
  const t = useT(profil);
  const biz = useBiz();
  const { venue, error, again } = biz;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  if (error) return <Sun name={t('title')} scrollRef={box} top={<Trouble error={error} onAgain={again} />} />;
  if (!venue) return <Sun name={t('title')} scrollRef={box} top={<Wait blocks={[1.2, 3, 0.7]} />} />;
  return <Place key={venue.id} biz={biz} venue={venue} box={box} />;
}

function Place({ biz, venue, box }: { biz: Biz; venue: BizVenue; box: React.RefObject<HTMLDivElement | null> }) {
  const t = useT(profil);
  const c = useT(copy);
  const f = useFormat();
  const w = useWords();
  const locale = useLocale();
  const { venueId, owner, zone, old } = biz;
  const mine = useQuery('biz.venues.mine');
  const show = useMutation('biz.venue.update');
  const menu = useQuery('biz.menu.get', { venueId });
  const offers = useQuery('biz.offers.list', { venueId });
  const friends = useQuery('biz.recommend.list', { venueId });
  const page = useQuery('venues.get', { venueId });
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const team = useQuery('biz.team.list', { venueId });
  const window = useRef<HTMLButtonElement>(null);

  const seen = venue.status === 'verified' && !venue.hidden;
  const state = venue.hidden && venue.status === 'verified' ? w.venue.hidden : w.venue[venue.status];
  const start = (venue.status === 'draft' || venue.status === 'rejected') && owner;
  const pending = venue.pendingChange;
  const others = mine.data?.filter(({ id }) => id !== venue.id) ?? [];
  const rating = page.data?.rating ?? null;
  const dishes = menu.data?.reduce((sum, { items }) => sum + items.length, 0) ?? 0;
  const active = offers.data?.filter(({ status }) => status === 'live').length ?? 0;
  const { open } = venue;
  const hour = open.open ? open.closesAt : open.opensAt;
  /** The window grows into its editor. */
  const edit = (press: Press) => {
    const from = window.current?.getBoundingClientRect();
    router.push('biz.card', {}, { ...press, ...(from && { morph: { id: 'biz-card', rect: { x: from.x, y: from.y, width: from.width, height: from.height } } }) });
  };
  const go = (name: RouteName) => (press: Press) => router.push(name as 'biz.team', {}, press);
  const invite = async () => {
    const sent = await share({ text: t('inviteText'), url: `${SITE}/${locale}/dla-lokali` }).catch(() => null);
    if (sent?.shared) feel('zgoda');
  };
  const ways: { name: RouteName; icon: IconName; hue: Barwa; label: string; sub?: string; on: boolean }[] = [
    { name: 'biz.stands', icon: 'qr', hue: HUE.scans, label: c('stands'), sub: t('standsSub'), on: owner },
    { name: 'biz.plan', icon: 'crown', hue: HUE.bookings, label: c('planTitle'), ...(plan.data && { sub: `${plan.data.plan.toUpperCase()}${plan.data.by === 'trial' && plan.data.until ? `, ${t('trialTo', { date: f.date(plan.data.until, 'short', { timeZone: zone }) })}` : ''}` }), on: owner },
    { name: 'biz.team', icon: 'people', hue: HUE.guests, label: c('team'), ...(team.data && { sub: t('people', { count: team.data.members.length }) }), on: true },
    { name: 'biz.results', icon: 'chart', hue: HUE.points, label: c('results'), sub: c('resultsSub'), on: true },
    { name: 'biz.settings', icon: 'bell', hue: HUE.events, label: t('settings'), sub: t('settingsSub'), on: true },
  ];

  return (
    <Sun
      scrollRef={box}
      help="biz.venue"
      name={
        <span className="bv-head">
          <button type="button" className="bv-logo" data-press="" disabled={!owner} aria-label={t(venue.logo ? 'logoChange' : 'logoAdd')} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('venue-logo', {})}>
            <ZnakLokalu venue={venue} size={56} />
            {owner ? <i aria-hidden="true"><Icon name={venue.logo ? 'edit' : 'plus'} size={13} weight={2.8} /></i> : null}
          </button>
          <button type="button" className="bv-state" data-press="" aria-label={`${venue.name}. ${seen ? t('visible') : state.title}. ${t('change')}`} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-venues')}>
            <span>{seen ? t('visible') : state.title}</span>{others.length ? <Icon name="down" size={14} weight={2.8} /> : null}
          </button>
        </span>
      }
      top={
        <>
          <Nazwa as="h1" max={104} lines={2} className="bv-name-big">{venue.name}</Nazwa>
          <p className="bv-line">{rating ? <><Icon name="star" size={16} filled />{f.number(rating.average)} · </> : null}{w.venueKinds[venue.kind]}{venue.district ? ` · ${venue.district}` : ''}</p>
          <button ref={window} type="button" className="bv-window" data-press="" data-morph="biz-card" aria-label={c('photosTitle')} onPointerDown={() => feel('dotyk')} onClick={(event) => router.push('biz.photos', {}, pressOf(event, event.currentTarget))}>
            <Okno photo={venue.photos[0] ?? null} kind={venue.kind} hue={venue} home={({ w: wide, h }) => { const side = Math.min(wide * 0.8, h / 1.14); return { x: (wide - side) / 2, y: 0, w: side, h: side * 1.14 }; }} glow alive />
            <span className="bv-plate"><Icon name={venue.photos.length ? 'image' : 'camera'} size={16} weight={2.2} />{venue.photos.length ? venue.photos.length : c('addPhoto')}</span>
          </button>
          <div className="bv-do">
            <Button icon={owner ? 'edit' : 'eye'} onPress={edit}>{c(owner ? 'edit' : 'seeAll')}</Button>
            <Button look="quiet" icon="eye" onPress={() => router.push('biz.preview')}>{c('guestEyes')}</Button>
          </div>
        </>
      }
    >
      {old || !seen || pending || show.error ? (
        <div className="bv-notes">
          {old ? <p className="su-text">{c('oldData')}</p> : null}
          {!seen ? (
            <div className="bv-say" data-test="status" {...barwa(venue.status === 'verified' ? HUE.guests : HUE.points)}>
              <b>{state.title}</b>
              <p>{state.body}</p>
              {venue.statement ? <p>{venue.statement.text || w.decisionReasons[venue.statement.reason]}</p> : null}
              {start ? <Button size="small" onPress={() => router.push('biz.start')}>{w.buttons.next}</Button> : null}
              {venue.hidden && venue.status === 'verified' && owner ? <Button size="small" busy={show.busy} onPress={() => void show.run({ venueId, patch: { hidden: false } })}>{c('showAgain')}</Button> : null}
            </div>
          ) : null}
          {pending ? (
            <div className="bv-say" data-test="pending" {...barwa(HUE.guests)}>
              {pending.name ? <p>{c('pendingName', { name: pending.name })}</p> : null}
              {pending.address ? <p>{c('pendingAddress', { address: pending.address })}</p> : null}
              {!pending.name && !pending.address ? <p>{c('pendingPin')}</p> : null}
            </div>
          ) : null}
          {show.error ? <Refused error={show.error} /> : null}
        </div>
      ) : null}

      <Tiles>
        <Tile hue={HUE.points} tall icon="menu" value={dishes || '+'} name={dishes ? t('menuOf', { count: dishes }) : c('addMenu')} label={dishes ? `${c('menu')}: ${dishes} ${t('menuOf', { count: dishes })}` : c('addMenu')} morph="biz-menu" onPress={go('biz.menu')} />
        <Tile hue={HUE.guests} value={hour ? f.time(hour, { timeZone: zone }) : '–'} name={t(open.why === 'no_hours' ? 'hoursAdd' : open.open ? 'openTo' : hour ? 'openFrom' : 'hours')} label={`${c('hoursTitle')}. ${f.open(open, { timeZone: zone })}`} onPress={go('biz.hours')} />
        <Tile hue={HUE.coupons} value={active} name={t('rewards', { count: active })} label={`${t('rewardsTitle')}: ${active}`} onPress={() => router.select('biz.offers')} />
        <Tile hue={HUE.reviews} value={rating ? f.number(rating.average) : '–'} name={rating ? c('reviews', { count: rating.count }) : c('noReviews')} label={`${c('reviewsTitle')}, ${rating ? f.number(rating.average) : c('noReviews')}`} morph="biz-reviews" onPress={go('biz.reviews')} />
        <Tile hue={HUE.stories} value={friends.data?.mine.length || '+'} name={t('friends')} label={`${t('friends')}: ${friends.data?.mine.length ?? 0}`} onPress={go('biz.recommend')} />
      </Tiles>

      <Going biz={biz} venue={venue} />
      <Words venueId={venueId} />

      <Part title={t('firm')}>
        <div className="bv-ways">{ways.filter(({ on }) => on).map(({ name, icon, hue, label, sub }) => <Way key={name} icon={icon} hue={hue} sub={sub} onPress={go(name)}>{label}</Way>)}
          <Way icon="share" hue={HUE.coupons} sub={t('inviteSub')} onPress={() => void invite()}>{t('invite')}</Way>
        </div>
        {owner ? null : <p className="su-text">{c('ownerOnly')}</p>}
      </Part>

      {others.length ? (
        <Part title={c('others')}>
          <div className="su-list"><List label={c('others')}>
            {others.map((one) => (
              <Item
                key={one.id}
                sub={one.access === 'active' ? w.role[one.role] : one.access === 'waiting' ? c('waiting') : c('refused')}
                start={<ZnakLokalu venue={one} size={46} />}
                {...(one.access === 'active' && { onPress: () => { worlds.setVenue(one.id); box.current?.scrollTo({ top: 0 }); say(c('switched', { name: one.name })); } })}
              >
                {one.name}
              </Item>
            ))}
          </List></div>
        </Part>
      ) : null}
      <div className="bv-end">
        <Button look="soft" icon="swap" onPress={() => void worlds.enter('guest')}>{c('toCity')}</Button>
        <p>{t('foot', { version: boot.appVersion })}</p>
      </div>
    </Sun>
  );
}

/** What goes on there now: stories and the events to come. */
function Going({ biz: { venueId, owner }, venue }: { biz: Biz; venue: BizVenue }) {
  const c = useT(copy);
  const f = useFormat();
  const w = useWords();
  const stories = useQuery('biz.stories.list', { venueId });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' });
  const live = stories.data?.filter((story) => story.live) ?? [];
  const next = events.data?.items.filter(({ cancelled }) => !cancelled).slice(0, 4) ?? [];
  return (
    <Part title={c('storiesAndEvents')}>
      <div className="bv-tiles k-rail">
        <button type="button" className="bv-tile" data-add="" data-press="" data-morph="story-new" {...barwa(HUE.stories)} onPointerDown={() => feel('dotyk')} onClick={(event) => router.push('biz.story-new', {}, pressOf(event, event.currentTarget, 'story-new'))}><Icon name="plus" size={34} weight={2.6} /><b>{c('addStory')}</b></button>
        {live.map((story) => (
          <button key={story.id} type="button" className="bv-tile" data-photo={story.photo ? '' : undefined} data-press="" {...barwa(HUE.stories)} onClick={() => (feel('dotyk'), sheets.open('biz-story', { storyId: story.id }))}>
            {story.photo ? <Photo photo={story.photo} /> : null}<span><b>{f.pick(story.text) || w.terms.story}</b></span>
          </button>
        ))}
        {next.map((event) => (
          <button key={event.id} type="button" className="bv-tile" data-tone={event.cover ? undefined : toneFor(venue.id)} data-photo={event.cover ? '' : undefined} data-press="" disabled={!owner} {...barwa(HUE.events)} onClick={() => (feel('dotyk'), router.push('biz.event-edit', { eventId: event.id }))}>
            {event.cover ? <Photo photo={event.cover} /> : null}<span><small>{f.date(event.startsAt, 'short')}</small><b>{f.pick(event.title)}</b></span>
          </button>
        ))}
      </div>
    </Part>
  );
}

/** The two newest opinions in the guests' own words. */
function Words({ venueId }: { venueId: string }) {
  const t = useT(profil);
  const c = useT(copy);
  const f = useFormat();
  const all = usePages('biz.reviews.list', { venueId });
  const [now] = useState(() => data.serverNow());
  const two: Review[] = all.data?.items.slice(0, 2) ?? [];
  if (!two.length) return null;
  return (
    <Part title={c('reviewsTitle')} aside={<button type="button" className="bv-all" data-press="" onClick={() => (feel('dotyk'), router.push('biz.reviews'))}>{t('all')}</button>}>
      <div className="bv-quotes">
        {two.map((review) => (
          <button key={review.id} type="button" className="bv-quote" data-press="" {...barwa(HUE.reviews)} onPointerDown={() => feel('dotyk')} onClick={(event) => router.push('biz.reviews', {}, pressOf(event, event.currentTarget))}>
            <span className="bv-stars" role="img" aria-label={t('stars', { count: review.stars })}>{Array.from({ length: 5 }, (_, i) => <Icon key={i} name="star" size={17} filled={i < review.stars} />)}</span>
            {review.text ? <p>{review.text}</p> : null}
            <small><b>{review.author}</b>, {f.relative(review.at, { now })}</small>
          </button>
        ))}
      </div>
    </Part>
  );
}
