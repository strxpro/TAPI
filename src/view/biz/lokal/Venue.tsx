/** "Twoja firma": the card exactly as a guest sees it, the menu, and everything about the venue in rows. */
import { useRef, useState } from 'react';
import { useMutation, usePages, useQuery } from '../../api';
import type { BizVenue } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Item, KIND_ICON, List, PageHead, Photo, pressOf, say, Screen, SectionHead, Segments, SwitchRow, TextButton, toneFor, Wait, type IconName, type Press } from '../../kit';
import { router, sheets, useScroll, worlds } from '../../shell/app';
import { hasScreen, type RouteName, type ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Refused, Trouble, useBiz, useWords, type Biz } from './common';
import './venue.css';

type Part = 'card' | 'menu' | 'data';

export default function Venue({ entryKey }: ScreenProps<'biz.venue'>) {
  const t = useT(copy);
  const w = useWords();
  const biz = useBiz();
  const { venueId, venue, owner, error, old, again } = biz;
  const mine = useQuery('biz.venues.mine');
  const show = useMutation('biz.venue.update');
  const [part, setPart] = useState<Part>('card');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const head = <PageHead eyebrow={venue?.name ?? '\u00a0'} title={t('yourPlace')} />;

  if (error) return <Screen scroll scrollRef={box}>{head}<Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen scroll scrollRef={box}>{head}<Wait blocks={[1, 0.6, 3.4]} /></Screen>;

  const seen = venue.status === 'verified' && !venue.hidden;
  const state = venue.hidden && venue.status === 'verified' ? w.venue.hidden : w.venue[venue.status];
  const pending = venue.pendingChange;
  const others = mine.data?.filter(({ id }) => id !== venue.id) ?? [];
  const start = (venue.status === 'draft' || venue.status === 'rejected') && owner;
  const place = [venue.district, venue.address.split(',').at(-1)?.trim()].filter(Boolean).join(', ');

  return (
    <Screen scroll scrollRef={box}>
      {head}
      {old ? <p className="b-hint">{t('oldData')}</p> : null}

      <div className="bv-who">
        <span className="bv-face" data-tone={toneFor(venue.id)}>{venue.photos[0] ? <Photo photo={venue.photos[0]} /> : venue.name.charAt(0)}</span>
        <span className="bv-who-words"><b>{venue.name}</b><small>{seen ? t('verified') : state.title}{place ? ` · ${place}` : ''}</small></span>
        {seen ? <span className="k-tick" data-on=""><Icon name="check" size={13} weight={3} /></span> : null}
      </div>
      {!seen ? (
        <div className="b-refused" data-test="status">
          <span className="k-square"><Icon name={venue.hidden ? 'eye' : 'clock'} size={16} /></span>
          <div>
            <b>{state.title}</b>
            <p>{state.body}</p>
            {venue.statement ? <p>{venue.statement.text || w.decisionReasons[venue.statement.reason]}</p> : null}
            {start ? <Button size="small" onPress={() => router.push('biz.start')}>{w.buttons.next}</Button> : null}
          </div>
        </div>
      ) : null}
      {venue.hidden && owner ? <SwitchRow icon="eye" value={false} disabled={show.busy} onChange={() => void show.run({ venueId, patch: { hidden: false } })}>{t('visibility')}</SwitchRow> : null}
      {show.error ? <Refused error={show.error} /> : null}
      {pending ? (
        <div className="bv-pending" data-test="pending">
          {pending.name ? <p>{t('pendingName', { name: pending.name })}</p> : null}
          {pending.address ? <p>{t('pendingAddress', { address: pending.address })}</p> : null}
          {!pending.name && !pending.address ? <p>{t('pendingPin')}</p> : null}
        </div>
      ) : null}

      <Segments label={t('yourPlace')} value={part} onChange={setPart} options={[{ id: 'card', name: t('card') }, { id: 'menu', name: t('menu') }, { id: 'data', name: t('data') }]} />
      <div key={part} className="bv-part k-rise">
        {part === 'card' ? <CardPart biz={biz} venue={venue} /> : part === 'menu' ? <MenuPart biz={biz} /> : <DataPart biz={biz} venue={venue} />}
      </div>

      {part === 'data' && others.length ? (
        <List title={t('others')}>
          {others.map((one) => (
            <Item
              key={one.id}
              sub={one.access === 'active' ? w.role[one.role] : one.access === 'waiting' ? t('waiting') : t('refused')}
              start={<Photo photo={one.cover} size={44} shape="soft" />}
              {...(one.access === 'active' && { onPress: () => { worlds.setVenue(one.id); setPart('card'); box.current?.scrollTo({ top: 0 }); say(t('switched', { name: one.name })); } })}
            >
              {one.name}
            </Item>
          ))}
        </List>
      ) : null}
      {part === 'data' ? (
        <>
          <Button look="quiet" icon="swap" onPress={() => void worlds.enter('guest')}>{t('toCity')}</Button>
          <p className="b-foot">{t('foot')}</p>
        </>
      ) : null}
    </Screen>
  );
}

/** The card as the guest has it on the phone, with one way to change it. */
function CardPart({ biz: { venueId, owner, zone }, venue }: { biz: Biz; venue: BizVenue }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const page = useQuery('venues.get', { venueId });
  const stories = useQuery('biz.stories.list', { venueId });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' });
  const card = useRef<HTMLElement>(null);
  const rating = page.data?.rating ?? null;
  const live = stories.data?.filter((story) => story.live) ?? [];
  const next = events.data?.items.filter(({ cancelled }) => !cancelled).slice(0, 4) ?? [];
  const say = f.pick(venue.about) || f.pick(venue.tagline);
  /** The whole card turns into its editor, not the button. */
  const edit = (press: Press) => {
    const box = card.current?.getBoundingClientRect();
    router.push('biz.card', {}, { ...press, ...(box && { morph: { id: 'biz-card', rect: { x: box.x, y: box.y, width: box.width, height: box.height } } }) });
  };
  return (
    <>
      <div className="bv-eye">
        <span className="k-square"><Icon name="eye" size={16} /></span>
        <p>{t('asGuest')}</p>
        <Button size="small" look={owner ? 'ink' : 'quiet'} onPress={edit}>{t(owner ? 'edit' : 'seeAll')}</Button>
      </div>
      <article ref={card} className="bv-card" data-morph="biz-card">
        <button type="button" className="bv-photo" data-tone={toneFor(venue.id)} data-press="" aria-label={owner ? `${t('photosTitle')}, ${t('photos', { count: venue.photos.length })}` : t('photosTitle')} onClick={(event) => (feel('dotyk'), router.push('biz.photos', {}, pressOf(event, event.currentTarget)))}>
          {venue.photos[0] ? <Photo photo={venue.photos[0]} /> : <Icon name={KIND_ICON[venue.kind]} size={34} />}
          <span className="bv-open" data-on={venue.open.open || undefined}>{f.open(venue.open, { timeZone: zone })}</span>
          {venue.photos.length > 1 || (!venue.photos.length && owner) ? <span className="bv-photo-do"><Icon name={venue.photos.length ? 'image' : 'camera'} size={15} />{venue.photos.length ? String(venue.photos.length) : t('addPhoto')}</span> : null}
        </button>
        <div className="bv-body">
          <h2>{venue.name}</h2>
          <p className="bv-data">
            {rating ? <><Icon name="star" size={13} filled /><b>{f.number(rating.average)}</b><span>{t('reviews', { count: rating.count })}</span></> : null}
            <span>{w.venueKinds[venue.kind]}</span>
            {venue.district ? <span>{venue.district}</span> : null}
          </p>
          <p className="bv-about" data-empty={say ? undefined : ''}>{say || t('addAbout')}</p>
          {hasScreen('guest.venue') ? <Button look="quiet" icon="eye" onPress={() => router.push('biz.preview')}>{t('guestEyes')}</Button> : null}
        </div>
      </article>

      <SectionHead>{t('storiesAndEvents')}</SectionHead>
      <div className="bv-tiles k-rail">
        <button type="button" className="bv-tile bv-add" data-press="" onClick={() => (feel('dotyk'), router.push('biz.story-new'))}><Icon name="plus" size={20} /><b>{t('addStory')}</b></button>
        {live.map((story) => (
          <button key={story.id} type="button" className="bv-tile" data-tone={toneFor(venueId)} data-photo={story.photo ? '' : undefined} data-press="" onClick={() => (feel('dotyk'), sheets.open('biz-story', { storyId: story.id }))}>
            {story.photo ? <Photo photo={story.photo} /> : null}<span><b>{f.pick(story.text) || w.terms.story}</b></span>
          </button>
        ))}
        {next.map((event) => (
          <button key={event.id} type="button" className="bv-tile" data-tone={event.cover ? undefined : 'card'} data-photo={event.cover ? '' : undefined} data-press="" disabled={!owner} onClick={() => (feel('dotyk'), router.push('biz.event-edit', { eventId: event.id }))}>
            {event.cover ? <Photo photo={event.cover} /> : null}<span><small>{f.date(event.startsAt, 'short')}</small><b>{f.pick(event.title)}</b></span>
          </button>
        ))}
      </div>

      <List label={t('reviewsTitle')}>
        <Item icon="chat" morph="biz-reviews" sub={rating ? t('reviews', { count: rating.count }) : t('noReviews')} end={rating ? <b>{f.number(rating.average)}</b> : undefined} onPress={(press) => router.push('biz.reviews', {}, press)}>{t('reviewsTitle')}</Item>
      </List>
    </>
  );
}

/** What stands on the menu now. All of it is changed on its own screen. */
function MenuPart({ biz: { venueId, owner } }: { biz: Biz }) {
  const t = useT(copy);
  const f = useFormat();
  const menu = useQuery('biz.menu.get', { venueId });
  const go = (press?: Press) => router.push('biz.menu', {}, press);
  if (menu.status === 'error' && !menu.data) return <Trouble error={menu.error} onAgain={() => void menu.refetch()} />;
  if (!menu.data) return <Wait rows={6} />;
  const sections = menu.data.filter(({ items }) => items.length);
  if (!sections.length) {
    return (
      <div className="bv-first" data-morph="biz-menu">
        <span className="k-square"><Icon name="menu" size={16} /></span>
        <h2>{t('menuFirst')}</h2>
        <p>{t('menuFirstText')}</p>
        {owner ? <Button icon="plus" onPress={() => go()}>{t('addMenu')}</Button> : null}
      </div>
    );
  }
  return (
    <>
      <div className="bv-eye">
        <span className="k-square"><Icon name="menu" size={16} /></span>
        <p>{t('menuCount', { count: sections.reduce((sum, { items }) => sum + items.length, 0) })}</p>
        <div data-morph="biz-menu"><Button size="small" look="ink" onPress={() => go()}>{t(owner ? 'edit' : 'soldOutToday')}</Button></div>
      </div>
      {sections.map((section) => (
        <List key={section.id} title={f.pick(section.name)}>
          {section.items.map((item) => (
            <Item key={item.id} sub={item.available ? f.pick(item.note) || undefined : t('notToday')} end={item.priceGrosze === null ? undefined : <b className="k-acc">{f.money(item.priceGrosze)}</b>}>
              <span className={item.available ? undefined : 'bv-out'}>{f.pick(item.name)}</span>
            </Item>
          ))}
        </List>
      ))}
    </>
  );
}

/** Everything about the venue: a name, how it stands now, a way in. */
function DataPart({ biz: { venueId, owner, zone }, venue }: { biz: Biz; venue: BizVenue }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const team = useQuery('biz.team.list', { venueId });
  const now = w.plan[plan.data?.plan ?? venue.plan].name;
  const rows: { name: RouteName; id: string; icon: IconName; label: string; sub?: string; on: boolean }[] = [
    { name: 'biz.card', id: 'biz-details', icon: 'shop', label: t('details'), sub: t('detailsSub'), on: true },
    { name: 'biz.hours', id: 'biz-hours', icon: 'clock', label: t('hoursTitle'), sub: f.open(venue.open, { timeZone: zone }), on: true },
    { name: 'biz.photos', id: 'biz-photos', icon: 'image', label: t('photosTitle'), sub: venue.photos.length ? t('photos', { count: venue.photos.length }) : t('addPhoto'), on: true },
    { name: 'biz.stands', id: 'biz-stands', icon: 'stand', label: t('stands'), sub: t('standsSub'), on: owner },
    { name: 'biz.plan', id: 'biz-plan', icon: 'crown', label: t('planTitle'), sub: `${t('planNow', { plan: now })}${plan.data?.by === 'trial' ? ` · ${w.terms.trial}` : ''}`, on: owner },
    { name: 'biz.team', id: 'biz-team', icon: 'people', label: t('team'), ...(team.data && { sub: t('teamSub', { count: team.data.members.length }) }), on: true },
    { name: 'biz.results', id: 'biz-results', icon: 'chart', label: t('results'), sub: t('resultsSub'), on: true },
    { name: 'biz.settings', id: 'biz-settings', icon: 'bell', label: t('settings'), sub: t('settingsSub'), on: true },
  ];
  return (
    <>
      {plan.data?.by === 'trial' && plan.data.until ? (
        <button type="button" className="bv-trial" data-press="" onClick={() => (feel('ugiecie'), router.push('biz.plan'))}>
          <Icon name="spark" size={20} />
          <span><b>{t('trialOn')}</b><small>{t('trialTill', { date: f.date(plan.data.until, 'long', { timeZone: zone }) })}</small></span>
          <Icon name="arrow" size={16} />
        </button>
      ) : null}
      <List label={t('data')}>
        {rows.filter(({ on }) => on).map(({ name, id, icon, label, sub }) => <Item key={id} icon={icon} morph={id} sub={sub} onPress={(press) => router.push(name as 'biz.team', {}, press)}>{label}</Item>)}
      </List>
      {owner ? null : <p className="b-hint b-mid">{t('ownerOnly')}</p>}
    </>
  );
}
