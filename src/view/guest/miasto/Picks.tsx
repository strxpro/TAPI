/** „Polecane”: a few things of open places, each with the reason it is here. And the way to tell what one likes. */
import { memo, useMemo, useState } from 'react';
import { useMutation, useQuery } from '../../api';
import type { InterestId, VenueCard } from '../../api/contract';
import { Button, Chip, feel, Icon, Nazwa, Pietro, pressOf, Rzecz, say, ZnakLokalu } from '../../kit';
import { notify, storage } from '../../feel/bridge';
import { INTERESTS } from '../../config/business';
import { dateKey, useFormat, useT, type Format } from '../../i18n/core';
import { router } from '../../shell/app';
import { barwa, hueFor } from '../../theme';
import type { City } from './data';
import { pickOut, type Pick } from './reasons';
import { openVenue } from './rows';
import { words } from './words';

const MOST = 5;
const LATER = 'city.interests.later';
/** So many to choose from at first; the rest one touch further. */
const FEW = 6;
/** „Później” is a no for a month, not for ever. */
const LATER_MS = 30 * 86_400_000;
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
  // A pink card on a pink floor is not a card: the floor takes the first colour that none of them wears.
  const floor = [hue, ...(events.length ? [] : [296]), 200, 125].find((one) => picks.every(({ venue }) => apart(hueFor(venue), one) > 24)) ?? hue;
  return (
    <Pietro hue={floor} title={t('picks')} full={false} id="picks" edge="tilt">
      {picks.length ? (
        <div className="od-picks" data-count={picks.length}>{picks.map((pick, i) => <One key={pick.venue.id} pick={pick} big={i === 0} />)}</div>
      ) : <p className="od-lead">{t('noPicks')}</p>}
      <Likes interests={interests} signedIn={Boolean(session?.me)} />
    </Pietro>
  );
});

const apart = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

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

function One({ pick, big }: { pick: Pick; big: boolean }) {
  const t = useT(words) as Say;
  const f = useFormat();
  const { venue } = pick;
  const why = reasonText(pick, t, f);
  const width = big ? 330 : 145;
  return (
    <button type="button" className="od-pick" data-big={big || undefined} data-morph={`venue-${venue.id}`} {...barwa(venue)} aria-label={`${venue.name}: ${why}`}
      onClick={(event) => {
        feel('wybor');
        openVenue(venue)(pressOf(event, event.currentTarget, `venue-${venue.id}`));
      }}>
      <span className="od-pick-thing"><Rzecz picture={venue.cover} kind={venue.kind} hue={venue} size={big ? 168 : 116} /></span>
      <span className="od-pick-say">
        <span className="od-pick-name"><ZnakLokalu venue={venue} size={28} /><Nazwa as="h3" max={big ? 27 : 19} lines={2} width={big ? width * 0.5 : width - 36}>{venue.name}</Nazwa></span>
        <small>{why}</small>
      </span>
    </button>
  );
}

/** What somebody likes: asked once, shown afterwards with a way to change it and to be told about news. */
function Likes({ interests, signedIn }: { interests: readonly InterestId[]; signedIn: boolean }) {
  const t = useT(words);
  const f = useFormat();
  const [later, setLater] = useState(() => Date.now() - Number(storage.get(LATER) ?? 0) < LATER_MS);
  const [mine, setMine] = useState<readonly InterestId[]>([]);
  const [all, setAll] = useState(false);
  const update = useMutation('profile.update', { reason: 'save' });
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
      <div className="od-likes" data-set="">
        <button type="button" className="od-line" data-press="" onClick={() => { feel('dotyk'); router.push('guest.interests'); }}><Icon name="star" size={19} /><span>{t('yourKinds', { list })}</span><b>{t('change')}</b></button>
        {prefs.status === 'ready' ? <button type="button" className="od-line" role="switch" aria-checked={on} aria-busy={set.busy || undefined} data-press="" onClick={() => void tell()}><Icon name={on ? 'check' : 'bell'} size={19} /><span>{t(on ? 'telling' : 'tell')}</span></button> : null}
      </div>
    );
  }
  if (later) return null;
  return (
    <div className="od-likes">
      <h3>{t('interests')}</h3>
      <p>{t('interestsText')}</p>
      <div>{(Object.keys(INTERESTS) as InterestId[]).slice(0, all ? undefined : FEW).map((id) => <Chip key={id} on={mine.includes(id)} onPress={() => setMine(mine.includes(id) ? mine.filter((one) => one !== id) : [...mine, id])}>{f.pick(INTERESTS[id].name)}</Chip>)}{all ? null : <Chip icon="plus" onPress={() => setAll(true)}>{t('likesMore')}</Chip>}</div>
      <p className="od-pair">
        <Button size="small" busy={update.busy} disabled={!mine.length} onPress={() => void update.run({ interests: [...mine] }).then((done) => done.ok && feel('zgoda'))}>{t('keep')}</Button>
        <Button size="small" look="soft" onPress={() => { setLater(true); void storage.set(LATER, String(Date.now())).catch(() => undefined); }}>{t('later')}</Button>
      </p>
    </div>
  );
}
