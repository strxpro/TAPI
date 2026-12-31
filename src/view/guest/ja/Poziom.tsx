/** „Poziom”: the way up as pins that grow, the weeks in a row, where points come from and where every one of them went. */
import type { CSSProperties } from 'react';
import { data, useQuery } from '../../api';
import type { LedgerEntry, PointsSummary, Streak } from '../../api/contract';
import { LEVELS, POINTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Icon, Offline, PinShape, pinPath, Problem, Wait, Wiersz, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { levelShare } from '../../shell/Corner';
import { barwa } from '../../theme';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { Outside } from './parts';

const WEEKS = 8;

export default function Level({ session }: CardProps) {
  const t = useT(copy);
  const { me } = session;
  const own = Boolean(me?.termsAccepted && !me.blocked);
  const points = useQuery('points.get', {}, { enabled: own });
  if (!own) return <div className="me-card"><Ladder /><Ways /><Outside session={session} /></div>;
  if (points.status === 'loading') return <Wait rows={5} />;
  if (points.status === 'error') return points.error.code === 'offline' ? <Offline onAgain={points.refetch} /> : <Problem title={t('pointsFailed')} onAgain={points.refetch}>{t('again')}</Problem>;
  return (
    <div className="me-card">
      <Ladder points={points.data} />
      <Ways streak={points.data.streak} />
      <History />
      <Group>
        <Row icon="people" hue={293} sub={t('inviteText')} onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('invite')}</Row>
      </Group>
    </div>
  );
}

/** Five levels, each pin bigger than the one before; the one I am filling now fills in front of my eyes. */
function Ladder({ points }: { points?: PointsSummary }) {
  const t = useT(copy);
  const f = useFormat();
  const now = points?.level.level ?? 1;
  const share = points ? levelShare(points.level) : 0;
  return (
    <ol className="me-ladder" {...barwa(91)}>
      {LEVELS.map(({ level, from, name }, i) => {
        const size = 34 + i * 9;
        const full = level < now ? 1 : level === now ? share : 0;
        return (
          <li key={level} aria-current={points && level === now ? 'step' : undefined}>
            <span style={{ width: size, height: (size * 23) / 22, clipPath: `path('${pinPath(size)}')` }}><i style={{ '--share': full, '--i': i } as CSSProperties} /></span>
            <b>{f.pick(name)}</b><small>{level === 1 ? t('fromStart') : f.points(from)}</small>
          </li>
        );
      })}
    </ol>
  );
}

function Ways({ streak }: { streak?: Streak }) {
  const t = useT(copy);
  const ways = [
    [`+${POINTS.visit + POINTS.firstVisit}`, t('forFirst'), 172], [`+${POINTS.visit}`, t('forNext'), 78], [t('upTo', { points: POINTS.streakMax }), t('forWeeks'), 293],
  ] as const;
  const full = !streak || streak.weeks === 0 ? 0 : Math.min(streak.weeks, streak.thisWeek ? WEEKS : WEEKS - 1);
  return (
    <Group title={t('ways')}>
      <ul className="me-ways">{ways.map(([points, text, hue]) => <li key={text} {...barwa(hue)}><b>{points}</b><small>{text}</small></li>)}</ul>
      {streak ? (
        <div className="me-weeks" {...barwa(293)}>
          <p><b>{streak.weeks ? t('weeks', { count: streak.weeks }) : t('noStreak')}</b> {t(!streak.weeks ? 'weekStart' : streak.thisWeek ? 'weekSafe' : 'weekDue')}</p>
          <span aria-hidden="true">{Array.from({ length: WEEKS }, (_, i) => <PinShape key={i} size={28} className={i < full ? 'me-week' : 'me-week-off'} />)}</span>
        </div>
      ) : null}
    </Group>
  );
}

const REASON = { visit: 'rVisit', first_visit: 'rFirst', streak: 'rStreak', claim: 'rClaim', refund: 'rRefund', adjust: 'rAdjust' } as const;

function Entry({ entry }: { entry: LedgerEntry }) {
  const t = useT(copy);
  const f = useFormat();
  const why = entry.note || t(REASON[entry.reason]);
  const { venue } = entry;
  return (
    <Wiersz start={venue ? <ZnakLokalu venue={venue} size={44} /> : <span className="me-coin" {...barwa(78)}><Icon name="coin" size={24} /></span>} end={`${entry.points > 0 ? '+' : ''}${f.number(entry.points)}`}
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
