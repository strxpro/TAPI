/** „Nagrody”: what the points can buy now, what is nearly there. Without an account: what waits in this town. */
import { useState } from 'react';
import { useQuery, useTown } from '../../api';
import type { Offer } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Offline, Problem, TextButton, Wait, Wiersz } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { Outside, Who } from './parts';

/** Rows before „Pokaż jeszcze”; what is still out of reach: the nearest, not a catalogue. */
const READY = 6;
const NEAR = 3;

export default function Rewards({ session }: CardProps) {
  const t = useT(copy);
  const { legal } = glossary[useLocale()];
  const { me } = session;
  const own = Boolean(me?.termsAccepted && !me.blocked);
  const points = useQuery('points.get', {}, { enabled: own });
  if (own && points.status === 'loading') return <Wait rows={5} />;
  if (own && points.status === 'error') return points.error.code === 'offline' ? <Offline onAgain={points.refetch} /> : <Problem title={t('pointsFailed')} onAgain={points.refetch}>{t('again')}</Problem>;
  return (
    <div className="me-card">
      {own ? <Afford balance={points.data?.balance ?? 0} /> : <><Waiting /><Outside session={session} title={t('prizesTitle')} text={t('prizesStranger')} reason="coupon" /></>}
      <Group note={`${legal.noPointsForReviews} ${legal.alcohol}`}>{null}</Group>
    </div>
  );
}

/** For somebody without an account: the same rewards, without a word about points that nobody has yet. */
function Waiting() {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const list = useQuery('coupons.list', { town: town.id });
  if (list.status === 'loading') return <Wait rows={3} />;
  if (list.status === 'error') return <Problem title={t('prizesFailed')} onAgain={list.refetch}>{t('again')}</Problem>;
  const items = [...list.data.items].sort((a, b) => a.cost - b.cost).slice(0, READY);
  if (!items.length) return <Nothing />;
  return (
    <Group title={t('inTown', { town: f.pick(town.name) })}>
      {items.map((offer) => (
        <Wiersz key={offer.id} picture={offer.photo ?? offer.venue.cover} kind={offer.venue.kind} hue={offer.venue} end={offer.cost ? f.number(offer.cost) : t('free')} label={`${f.pick(offer.title)}, ${offer.venue.name}, ${offer.cost ? f.points(offer.cost) : t('free')}`} sub={<Who venue={offer.venue} />} onPress={() => void show(offer)}>{f.pick(offer.title)}</Wiersz>
      ))}
    </Group>
  );
}
function Nothing() {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  return (
    <Group title={t('noPrizes')} note={t('noPrizesText', { town: f.pick(town.name) })}>
      <Button size="small" look="soft" icon="pin" onPress={() => void sheets.open('town', {})}>{t('otherTown')}</Button>
    </Group>
  );
}

const show = async (offer: Offer) => {
  const taken = await sheets.ask('offer', { offerId: offer.id, venueId: offer.venue.id });
  if (taken) router.push('guest.claim', { claimId: taken.claimId });
};

function Prize({ offer, balance }: { offer: Offer; balance: number }) {
  const t = useT(copy);
  const f = useFormat();
  const ready = offer.my.canClaim;
  return (
    <Wiersz picture={offer.photo ?? offer.venue.cover} kind={offer.venue.kind} hue={offer.venue} dim={!ready} end={offer.cost ? f.number(offer.cost) : t('free')}
      label={`${f.pick(offer.title)}, ${offer.venue.name}, ${offer.cost ? f.points(offer.cost) : t('free')}${ready ? '' : `, ${t('missing', { points: f.points(offer.cost - balance) })}`}`}
      sub={<Who venue={offer.venue} note={ready ? null : t('missing', { points: f.points(offer.cost - balance) })} />} onPress={() => void show(offer)}>
      {f.pick(offer.title)}
    </Wiersz>
  );
}

function Afford({ balance }: { balance: number }) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const [whole, setWhole] = useState(false);
  const ready = useQuery('coupons.list', { claimable: true, town: town.id });
  const all = useQuery('coupons.list', { town: town.id });
  if (ready.status === 'loading' || all.status === 'loading') return <Group title={t('afford')}><Wait rows={3} /></Group>;
  if (ready.status === 'error' || all.status === 'error') {
    return <Problem title={t('prizesFailed')} onAgain={() => { ready.refetch(); all.refetch(); }}>{t('again')}</Problem>;
  }
  const now = [...ready.data.items].sort((a, b) => a.cost - b.cost);
  const near = all.data.items.filter(({ my, cost }) => my.why === 'points' && cost > balance).sort((a, b) => a.cost - b.cost).slice(0, NEAR);
  if (!now.length && !near.length) {
    return <Nothing />;
  }
  return (
    <>
      {now.length ? (
        <Group title={t('afford')}>
          {(whole ? now : now.slice(0, READY)).map((offer) => <Prize key={offer.id} offer={offer} balance={balance} />)}
          {!whole && now.length > READY ? <TextButton onPress={() => setWhole(true)}>{t('morePrizes', { count: now.length - READY })}</TextButton> : null}
        </Group>
      ) : null}
      {near.length ? <Group title={t('soon')}>{near.map((offer) => <Prize key={offer.id} offer={offer} balance={balance} />)}</Group> : null}
    </>
  );
}
