/** Points as a ring that fills up to the next level, and what they can be swapped for right now. */
import { useState, type CSSProperties } from 'react';
import { useQuery, useSession } from '../../api';
import type { Offer, PointsSummary } from '../../api/contract';
import { LEVELS, POINTS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Count, Icon, Offline, Photo, Problem, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { useLooked, useShown } from '../nagrody/seen';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import './ja.css';

const ROUND = 2 * Math.PI * 42;
/** Offers that are still out of reach: the nearest ones, not a catalogue. */
const NEAR = 4;
const FIRST = 3;

function Ring({ points, active }: { points: PointsSummary; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const me = useSession()?.me;
  const { balance, level } = points;
  const shown = useShown(balance, active);
  useLooked(me?.id, shown);
  const now = LEVELS.find((one) => one.level === level.level);
  const part = level.toNext === null || !now ? 1 : (level.earned - now.from) / Math.max(1, level.earned - now.from + level.toNext);
  return (
    <section className="me-ring" style={{ '--part': part } as CSSProperties}>
      <div className="me-ring-top">
        <div className="me-ring-round" role="img" aria-label={`${t('level')} ${level.level}${now ? `, ${f.pick(now.name)}` : ''}`}>
          <svg viewBox="0 0 96 96" aria-hidden="true">
            <circle cx="48" cy="48" r="42" /><circle cx="48" cy="48" r="42" style={{ strokeDasharray: ROUND, strokeDashoffset: ROUND * (1 - part) }} className="me-ring-line" />
          </svg>
          <i aria-hidden="true" style={{ transform: `rotate(${part * 360}deg)` }}><i /></i>
          <span aria-hidden="true"><small>{t('level')}</small><b>{level.level}</b></span>
        </div>
        <div className="me-ring-text">
          <h2 className="k-eyebrow">{t('points')}</h2>
          <p className="me-ring-count"><Count value={shown} /><small>{t('pts')}</small></p>
          <p>{now ? <b>{f.pick(now.name)}. </b> : null}{level.toNext === null ? t('lastLevel') : t('toNext', { points: f.points(level.toNext), level: level.level + 1 })}</p>
        </div>
      </div>
      <ul>
        <li><b>+{POINTS.visit + POINTS.firstVisit}</b><small>{t('forFirst')}</small></li>
        <li><b>+{POINTS.visit}</b><small>{t('forNext')}</small></li>
        <li><b>{t('upTo', { points: POINTS.streakMax })}</b><small>{t('forWeeks')}</small></li>
      </ul>
    </section>
  );
}

function Prize({ offer, balance, turn }: { offer: Offer; balance: number; turn: number }) {
  const t = useT(copy);
  const f = useFormat();
  const ready = offer.my.canClaim;
  const title = f.pick(offer.title);
  const show = () => sheets.open('offer', { offerId: offer.id, venueId: offer.venue.id });
  return (
    <article className="me-prize k-rise" data-ready={ready || undefined} style={{ '--turn': turn, '--part': ready ? 1 : Math.min(1, balance / Math.max(1, offer.cost)) } as CSSProperties}>
      <span className="me-prize-photo"><Photo photo={offer.photo ?? offer.venue.cover} />{ready ? <span className="k-tick" data-on=""><Icon name="check" size={11} weight={3.4} /></span> : null}</span>
      <div><h3>{title}</h3><p>{offer.venue.name}</p>{ready ? null : <i />}<small>{ready ? (offer.cost ? f.points(offer.cost) : t('free')) : t('missing', { points: f.points(offer.cost - balance) })}</small></div>
      <Button size="small" look={ready ? 'main' : 'quiet'} label={`${ready ? t('take') : t('see')}: ${title}, ${offer.venue.name}`} onPress={show}>{ready ? t('take') : t('see')}</Button>
    </article>
  );
}

function Prizes({ balance }: { balance: number }) {
  const t = useT(copy);
  const [whole, setWhole] = useState(false);
  const ready = useQuery('coupons.list', { claimable: true });
  const all = useQuery('coupons.list');
  if (ready.status === 'loading' || all.status === 'loading') return <Wait rows={3} />;
  if (ready.status === 'error' || all.status === 'error') {
    return <Problem title={t('prizesFailed')} onAgain={() => { ready.refetch(); all.refetch(); }}>{t('again')}</Problem>;
  }
  const now = ready.data.items;
  const near = all.data.items.filter(({ my, cost }) => my.why === 'points' && cost > balance).sort((a, b) => a.cost - b.cost).slice(0, NEAR);
  if (!now.length && !near.length) return <div className="me-dash"><b>{t('noPrizes')}</b><p>{t('noPrizesText')}</p></div>;
  return (
    <section className="u-group">
      <div className="u-group-head"><h2 className="k-eyebrow">{t(now.length ? 'prizes' : 'nearPrizes')}</h2>{now.length ? <span className="me-count">{t('readyCount', { count: now.length })}</span> : null}</div>
      {[...(whole ? now : now.slice(0, FIRST)), ...near].map((offer, i) => <Prize key={offer.id} offer={offer} balance={balance} turn={i} />)}
      {!whole && now.length > FIRST ? <Button size="small" look="quiet" onPress={() => setWhole(true)}>{t('morePrizes', { count: now.length - FIRST })}</Button> : null}
    </section>
  );
}

export function RewardsPart({ active }: { active: boolean }) {
  const t = useT(copy);
  const { legal } = glossary[useLocale()];
  const points = useQuery('points.get');
  if (points.status === 'loading') return <Wait blocks={[2, 1, 1]} />;
  if (points.status === 'error') return points.error.code === 'offline' ? <Offline onAgain={points.refetch} /> : <Problem title={t('pointsFailed')} onAgain={points.refetch}>{t('again')}</Problem>;
  return (
    <>
      <Ring points={points.data} active={active} />
      <Prizes balance={points.data.balance} />
      <Group note={`${legal.noPointsForReviews} ${legal.alcohol}`}>
        <Row icon="coin" onPress={(press) => router.push('guest.points', {}, press)}>{t('history')}</Row>
        <Row icon="crown" sub={t('places', { count: points.data.places })} onPress={(press) => router.push('guest.visits', {}, press)}>{t('visited')}</Row>
      </Group>
    </>
  );
}
