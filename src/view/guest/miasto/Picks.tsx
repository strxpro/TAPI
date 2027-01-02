/** „Polecane”: a few things of open places, each with the reason it is here. And the way to tell what one likes. */
import { memo, useMemo } from 'react';
import { useMutation, useQuery } from '../../api';
import type { InterestId, VenueCard } from '../../api/contract';
import { feel, Icon, Nazwa, Pietro, pressOf, Rzecz, say } from '../../kit';
import { notify } from '../../feel/bridge';
import { INTERESTS } from '../../config/business';
import { dateKey, useFormat, useT, type Format } from '../../i18n/core';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { useWide } from './Band';
import type { City } from './data';
import { pickOut, type Pick } from './reasons';
import { openVenue } from './rows';
import { words } from './words';

const MOST = 5;
const NONE: readonly never[] = [];

export const Picks = memo(function Picks({ city, hue, beside }: { city: City; hue: number; beside: string | null }) {
  const t = useT(words);
  const { venues, events, town, today, session } = city;
  const interests = session?.me?.interests ?? (NONE as readonly InterestId[]);
  const offers = useQuery('coupons.list', { town: town.id, limit: 50 }, { keepPrevious: true }).data?.items;
  const picks = useMemo(
    () => pickOut(venues.filter(({ id }) => id !== beside), { offers: offers ?? NONE, interests, events, today: (event) => dateKey(event.startsAt, town.timezone) === today }, MOST),
    [venues, beside, offers, interests, events, town.timezone, today],
  );
  const wide = useWide() - 40;
  return (
    <Pietro hue={hue} title={t('picks')} full={false} id="picks" edge="tilt">
      {picks.length ? (
        <div className="od-picks">{picks.map((pick) => <One key={pick.venue.id} pick={pick} wide={wide} />)}</div>
      ) : <p className="od-lead">{t('noPicks')}</p>}
      <Likes interests={interests} signedIn={Boolean(session?.me)} />
    </Pietro>
  );
});

type Say = ReturnType<typeof useT<(typeof words)['pl']>>;
function reasonText({ reason }: Pick, t: Say, f: Format): string {
  switch (reason.why) {
    case 'coupon': return t('whyCoupon', { reward: f.pick(reason.offer.title) });
    case 'offer': return t('whyOffer', { points: f.points(reason.points) });
    case 'followed': return t('whyFollowed');
    case 'saved': return t('whySaved');
    case 'new': return t('whyNew');
    case 'popular': return t('whyLiked');
    case 'always': return t('whyOpenNight');
    case 'kind': return t('whyKind', { kind: f.pick(INTERESTS[reason.interest].name).toLowerCase() });
    case 'event': return t('whyEvent', { title: f.pick(reason.event.title) });
    case 'visits': return t('whyVisited', { count: reason.count });
    case 'near': return t('whyNear', { distance: f.distance(reason.metres) });
    case 'rated': return t('whyRated', { rating: reason.average.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
    case 'till': return t('whyTill', { time: f.time(reason.at) });
  }
}

/** The thing itself and its name beside it, once at the left and once at the right, like on the table above. */
function One({ pick, wide }: { pick: Pick; wide: number }) {
  const t = useT(words) as Say;
  const f = useFormat();
  const { venue } = pick;
  const why = reasonText(pick, t, f);
  const size = Math.round(wide * 0.38);
  return (
    <button type="button" className="od-pick" data-press="" data-morph={`venue-${venue.id}`} {...barwa(venue)} aria-label={`${venue.name}: ${why}`}
      onClick={(event) => {
        feel('wybor');
        openVenue(venue)(pressOf(event, event.currentTarget, `venue-${venue.id}`));
      }}>
      <span className="od-pick-thing"><Rzecz picture={venue.cover} kind={venue.kind} hue={venue} size={size} /></span>
      <span className="od-pick-say"><Nazwa as="h3" max={30} lines={3} width={wide - size - 14}>{venue.name}</Nazwa><small>{why}</small></span>
    </button>
  );
}

/** What somebody likes: asked once, shown afterwards with a way to change it and to be told about news. */
function Likes({ interests, signedIn }: { interests: readonly InterestId[]; signedIn: boolean }) {
  const t = useT(words);
  const f = useFormat();
  const prefs = useQuery('inbox.prefs', {}, { enabled: signedIn && interests.length > 0 });
  const set = useMutation('inbox.setPrefs', { reason: 'save' });
  if (interests.length) {
    const on = prefs.data?.discover === true;
    const list = interests.map((id) => f.pick(INTERESTS[id].name).toLowerCase()).join(', ');
    const tell = async () => {
      if (set.busy) return;
      if (!on) {
        const allowed = (await notify.permission().catch(() => 'denied')) === 'granted' || (await notify.ask().catch(() => 'denied')) === 'granted';
        if (!allowed) return void say(t('tellOff'), { urgent: true });
      }
      const done = await set.run({ discover: !on });
      if (!done.ok) return;
      feel(on ? 'cofnij' : 'zatrzask');
      if (!on) say(t('tellText'));
    };
    return (
      <div className="od-likes">
        <button type="button" className="od-line" data-press="" onClick={() => { feel('dotyk'); router.push('guest.interests'); }}><Icon name="star" size={19} /><span>{t('yourKinds', { list })}</span><b>{t('change')}</b></button>
        {prefs.status === 'ready' ? <button type="button" className="od-line" role="switch" aria-checked={on} aria-busy={set.busy || undefined} data-press="" onClick={() => void tell()}><Icon name={on ? 'check' : 'bell'} size={19} /><span>{t(on ? 'telling' : 'tell')}</span></button> : null}
      </div>
    );
  }
  return (
    <div className="od-likes">
      <button type="button" className="od-line" data-press="" onClick={() => { feel('dotyk'); router.push('guest.interests'); }}><Icon name="star" size={19} /><span>{t('interests')}</span><b>{t('choose')}</b></button>
    </div>
  );
}
