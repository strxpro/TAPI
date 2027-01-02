/** „Nagrody”: what the points can buy now and what is nearly there. Without an account: what waits in this town. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { data, FIRST_TOWN, useCountdown, useQuery, useTown } from '../../api';
import type { Claim, Offer, Town } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, feel, Offline, Problem, TextButton, Wait, Wiersz } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { barwa } from '../../theme';
import { Group } from '../ustawienia/parts';
import { copy } from './copy';
import { Outside, Who } from './parts';

/** Rows before „Pokaż jeszcze”; what is still out of reach: the nearest first. */
const READY = 6;
const NEAR = 3;
const HOUR = 3_600_000;

export default function Rewards({ session, active }: CardProps) {
  const t = useT(copy);
  const { legal } = glossary[useLocale()];
  const { me } = session;
  const own = Boolean(me?.termsAccepted && !me.blocked);
  const here = useTown().town;
  /** Nothing in this town: the rewards of the one where there are some, without leaving it. */
  const [away, setAway] = useState(false);
  const at = { town: away ? FIRST_TOWN : here, onAway: () => setAway(true) };
  const points = useQuery('points.get', {}, { enabled: own });
  if (own && points.status === 'loading') return <Wait rows={5} />;
  if (own && points.status === 'error') return points.error.code === 'offline' ? <Offline onAgain={points.refetch} /> : <Problem title={t('pointsFailed')} onAgain={points.refetch}>{t('again')}</Problem>;
  return (
    <div className="me-card">
      {own ? <Afford balance={points.data?.balance ?? 0} active={active} {...at} /> : <><Waiting {...at} /><Outside session={session} title={t('prizesTitle')} text={t('prizesStranger')} reason="coupon" /></>}
      <Group note={`${legal.noPointsForReviews} ${legal.alcohol}`}>{null}</Group>
    </div>
  );
}

interface Where { town: Town; onAway(): void }

/** For somebody without an account: the same rewards, without a word about points that nobody has yet. */
function Waiting({ town, onAway }: Where) {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('coupons.list', { town: town.id });
  if (list.status === 'loading') return <Wait rows={3} />;
  if (list.status === 'error') return <Problem title={t('prizesFailed')} onAgain={list.refetch}>{t('again')}</Problem>;
  const items = [...list.data.items].sort((a, b) => a.cost - b.cost).slice(0, READY);
  if (!items.length) return <Nothing town={town} onAway={onAway} />;
  return (
    <Group title={t('inTown', { town: f.pick(town.name) })}>
      {items.map((offer) => (
        <Wiersz key={offer.id} picture={offer.photo ?? offer.venue.cover} kind={offer.venue.kind} hue={offer.venue} end={offer.cost ? f.points(offer.cost) : t('free')} label={`${f.pick(offer.title)}, ${offer.venue.name}, ${offer.cost ? f.points(offer.cost) : t('free')}`} sub={<Who venue={offer.venue} />} onPress={() => void show(offer)}>{f.pick(offer.title)}</Wiersz>
      ))}
    </Group>
  );
}
function Nothing({ town, onAway }: Where) {
  const t = useT(copy);
  const f = useFormat();
  const there = useQuery('coupons.list', { town: FIRST_TOWN.id }, { enabled: town.id !== FIRST_TOWN.id }).data?.items.length;
  return (
    <Empty icon="crown" title={t('noPrizes')} next={there ? { name: t('prizesThere'), onPress: onAway } : { name: t('otherTown'), onPress: () => void sheets.open('town', {}) }}>{t('noPrizesText', { town: f.pick(town.name) })}</Empty>
  );
}

const show = async (offer: Offer): Promise<boolean> => {
  const taken = await sheets.ask('offer', { offerId: offer.id, venueId: offer.venue.id });
  if (taken) router.push('guest.claim', { claimId: taken.claimId });
  return Boolean(taken);
};

interface PrizeProps {
  offer: Offer;
  balance: number;
  /** It is already in my pocket, with this code. */
  claim?: Claim | undefined;
  /** Taken a moment ago: the row lights up when the coupon is closed again. */
  won?: boolean;
  onShow(): void;
}
function Prize({ offer, balance, claim, won, onShow }: PrizeProps) {
  const t = useT(copy);
  const f = useFormat();
  const { venue, cost, my } = offer;
  const title = f.pick(offer.title);
  const lacks = my.why === 'points' ? cost - balance : 0;
  const left = useCountdown(claim?.expiresAt ?? null);
  const price = cost ? f.points(cost) : t('free');
  const note = claim ? (left < HOUR ? t('left', { time: f.countdown(left) }) : f.moment(claim.expiresAt, { now: data.serverNow() })) : lacks > 0 ? t('missing', { points: f.points(lacks) }) : price;
  useEffect(() => { if (won) feel('zgoda'); }, [won]);
  return (
    <div className="me-prize" data-won={won || undefined} {...barwa(venue)}>
      {won ? <span className="me-coins" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--x': `${Math.round(Math.cos(i * 0.63) * (54 + (i % 3) * 22))}px`, '--y': `${Math.round(Math.sin(i * 0.63) * (38 + (i % 2) * 18))}px`, '--late': `${i * 18}ms` } as CSSProperties} />)}</span> : null}
      <Wiersz
        picture={offer.photo ?? venue.cover} kind={venue.kind} hue={venue} code={claim?.code ? `${claim.code.slice(0, 3)} ${claim.code.slice(3)}` : null}
        end={my.canClaim ? <span className="me-take">{t('take')}</span> : lacks > 0 ? f.number(cost) : null}
        label={[title, venue.name, price, claim ? t('yours') : my.canClaim ? t('take') : lacks > 0 ? note : null].filter(Boolean).join(', ')}
        sub={<Who venue={venue} note={note} />} onPress={claim ? (press) => router.push('guest.claim', { claimId: claim.id }, press) : onShow}
      >
        {title}
      </Wiersz>
      {lacks > 0 ? <i className="me-prize-bar"><i style={{ transform: `scaleX(${(balance / cost).toFixed(3)})` }} /></i> : null}
    </div>
  );
}

function Afford({ balance, active, town, onAway }: Where & { balance: number; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const here = useTown().town;
  const [whole, setWhole] = useState(false);
  const [far, setFar] = useState(false);
  const ready = useQuery('coupons.list', { claimable: true, town: town.id, limit: 50 });
  const all = useQuery('coupons.list', { town: town.id, limit: 50 });
  const mine = useQuery('coupons.mine', { status: 'active' }).data?.items ?? [];
  const [won, setWon] = useState<string | null>(null);
  const asking = useRef(false);
  if (ready.status === 'loading' || all.status === 'loading') return <Group title={t('afford')}><Wait rows={3} /></Group>;
  if (ready.status === 'error' || all.status === 'error') {
    return <Problem title={t('prizesFailed')} onAgain={() => { ready.refetch(); all.refetch(); }}>{t('again')}</Problem>;
  }
  const claimOf = (offer: Offer) => mine.find((claim) => claim.offerId === offer.id);
  const held = all.data.items.filter(claimOf);
  // One coupon runs at a time: the others wait for it, but the points are there.
  const next = all.data.items.filter((offer) => offer.my.why === 'other_active' && !claimOf(offer) && offer.cost <= balance);
  const now = [...held, ...[...ready.data.items.filter((offer) => !claimOf(offer)), ...next].sort((a, b) => a.cost - b.cost)];
  const near = all.data.items.filter(({ my, cost }) => my.why === 'points' && cost > balance).sort((a, b) => a.cost - b.cost);
  const some = now.length ? NEAR : READY;
  if (!now.length && !near.length) return <Nothing town={town} onAway={onAway} />;
  const take = async (offer: Offer) => {
    if (asking.current) return;
    asking.current = true;
    if (await show(offer)) setWon(offer.id);
    asking.current = false;
  };
  const row = (offer: Offer) => <Prize key={offer.id} offer={offer} balance={balance} claim={claimOf(offer)} won={active && won === offer.id} onShow={() => void take(offer)} />;
  const have = <b className="me-have">{t('youHave', { points: f.points(balance) })}</b>;
  return (
    <>
      {now.length ? (
        <Group title={town.id === here.id ? t('afford') : t('inTown', { town: f.pick(town.name) })} aside={have}>
          {held.length && next.length ? <p className="me-lead">{t('oneByOne')}</p> : null}
          {(whole ? now : now.slice(0, READY)).map(row)}
          {!whole && now.length > READY ? <TextButton onPress={() => setWhole(true)}>{t('morePrizes', { count: now.length - READY })}</TextButton> : null}
        </Group>
      ) : null}
      {near.length ? (
        <Group title={now.length ? t('soon') : t('inTown', { town: f.pick(town.name) })} {...(!now.length && { aside: have })}>
          {(far ? near : near.slice(0, some)).map(row)}
          {!far && near.length > some ? <TextButton onPress={() => setFar(true)}>{t('morePrizes', { count: near.length - some })}</TextButton> : null}
        </Group>
      ) : null}
    </>
  );
}
