/** „Poziom”: how many points and how far to the next level, in one sentence and one bar; where points come from; the last few. */
import type { CSSProperties } from 'react';
import { data, useQuery } from '../../api';
import type { LedgerEntry, PointsSummary, Streak } from '../../api/contract';
import { LEVELS, POINTS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Icon, Offline, Problem, Wait, Wiersz, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { levelShare } from '../../shell/Corner';
import { barwa } from '../../theme';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { Outside } from './parts';

export default function Level({ session }: CardProps) {
  const t = useT(copy);
  const { me } = session;
  const own = Boolean(me?.termsAccepted && !me.blocked);
  const points = useQuery('points.get', {}, { enabled: own });
  if (!own) return <div className="me-card"><Outside session={session} /><Ways /></div>;
  if (points.status === 'loading') return <Wait rows={5} />;
  if (points.status === 'error') return points.error.code === 'offline' ? <Offline onAgain={points.refetch} /> : <Problem title={t('pointsFailed')} onAgain={points.refetch}>{t('again')}</Problem>;
  return (
    <div className="me-card">
      <Far points={points.data} />
      <Ways streak={points.data.streak} />
      <History />
    </div>
  );
}

function Far({ points: { balance, level } }: { points: PointsSummary }) {
  const t = useT(copy);
  const f = useFormat();
  const [from, to] = [level.level, level.level + 1].map((number) => LEVELS.find((one) => one.level === number));
  return (
    <section className="me-far" {...barwa(91)}>
      <h2>{t('have', { count: balance, points: f.number(balance) })}</h2>
      <p>{to && level.toNext !== null ? t('toLevel', { count: level.toNext, points: f.number(level.toNext), level: f.pick(to.name) }) : t('topLevel')}</p>
      <i className="me-bar" style={{ '--share': Math.max(0.04, levelShare(level)) } as CSSProperties}><i /></i>
      <span><b>{from ? f.pick(from.name) : null}</b>{to ? <b>{f.pick(to.name)}</b> : null}</span>
    </section>
  );
}

function Ways({ streak }: { streak?: Streak }) {
  const t = useT(copy);
  const ways = [
    [`+${POINTS.visit + POINTS.firstVisit}`, t('forFirst'), null],
    [`+${POINTS.visit}`, t('forNext'), null],
    [t('upTo', { points: POINTS.streakMax }), t('forWeeks'), streak?.weeks ? `${t('weeks', { count: streak.weeks })}. ${t(streak.thisWeek ? 'weekSafe' : 'weekDue')}` : t('weekStart')],
  ] as const;
  return (
    <Group title={t('ways')} note={t('levelStays')}>
      <ul className="me-ways">{ways.map(([points, text, more]) => <li key={text}><b>{points}</b><span>{text}{more ? <small>{more}</small> : null}</span></li>)}</ul>
    </Group>
  );
}

function Entry({ entry }: { entry: LedgerEntry }) {
  const { ledger } = glossary[useLocale()];
  const f = useFormat();
  const why = entry.note || ledger[entry.reason];
  const { venue } = entry;
  return (
    <Wiersz start={venue ? <ZnakLokalu venue={venue} size={44} /> : <span className="me-coin" {...barwa(78)}><Icon name="coin" size={24} /></span>} end={f.points(entry.points, { sign: true })}
      sub={`${venue ? `${why}, ` : ''}${f.day(entry.at, { now: data.serverNow() })}`} {...(venue && { onPress: (press) => router.push('guest.venue', { venueId: venue.id }, press) })}>
      {venue?.name ?? why}
    </Wiersz>
  );
}

function History() {
  const t = useT(copy);
  const list = useQuery('points.ledger', { limit: 3 }).data?.items;
  if (!list) return null;
  return (
    <Group title={t('history')} {...(!list.length && { note: t('noHistory') })}>
      {list.map((entry) => <Entry key={entry.id} entry={entry} />)}
      <Row icon="coin" hue={78} onPress={(press) => router.push('guest.points', {}, press)}>{t('wholeHistory')}</Row>
    </Group>
  );
}
