/**
 * „Punkty”: how many there are to spend, the level and what it is for, how points come, and every one of them so far.
 * A room of the panel, and the screen `guest.points` for links.
 */
import { useState, type CSSProperties } from 'react';
import { data, usePages, useQuery } from '../../api';
import type { PointsSummary, Streak } from '../../api/contract';
import { LEVELS, POINTS, TAP } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Count, Icon, Offline, PinShape, Problem, TextButton, Wait, Wiersz, ZnakLokalu } from '../../kit';
import { openPanel, router } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { levelShare } from '../../shell/Corner';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { useLooked, useShown } from '../nagrody/seen';
import { Group } from '../ustawienia/parts';
import { copy } from './copy';
import { together, type Visit, type Why } from './ledger';
import { useJoined } from './mine';
import { Outside, RoomScreen } from './parts';

/** A page of the history. */
const PAGE = 12;

export function Points({ session, active }: CardProps) {
  const t = useT(copy);
  const { legal } = glossary[useLocale()];
  const { me } = session;
  const own = Boolean(me?.termsAccepted && !me.blocked);
  const points = useQuery('points.get', {}, { enabled: own });
  const joined = useJoined();
  if (own && points.status === 'loading') return <Wait rows={5} />;
  if (own && points.status === 'error') return points.error.code === 'offline' ? <Offline onAgain={points.refetch} /> : <Problem title={t('pointsFailed')} onAgain={points.refetch}>{t('again')}</Problem>;
  return (
    <div className="me-card">
      {own && points.data ? <Far points={points.data} personId={me?.id} active={active} /> : <Outside session={session} reason="points" />}
      {own && !points.data?.visits && joined ? <Button icon="scan" onPress={() => router.select('guest.tap')}>{t('firstPoints')}</Button> : null}
      <Ways {...(own && points.data && { streak: points.data.streak })} />
      {own ? <History /> : null}
      <p className="u-note">{t('gratis')} {legal.noPointsForReviews} {legal.alcohol}</p>
    </div>
  );
}
export default Points;

export function PointsScreen(props: ScreenProps<'guest.points'>) {
  const t = useT(copy);
  return <RoomScreen {...props} title={t('rLevel')}>{(room) => <Points {...room} />}</RoomScreen>;
}

function Far({ points: { balance, level }, personId, active }: { points: PointsSummary; personId: string | undefined; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const [all, setAll] = useState(false);
  const shown = useShown(balance, active);
  useLooked(personId, shown);
  const [now, next] = [level.level, level.level + 1].map((number) => LEVELS.find((one) => one.level === number));
  return (
    <section className="me-far" {...barwa(91)}>
      <div className="me-far-sum">
        <h2 aria-label={`${f.number(balance)} ${t('toSpend', { count: balance })}`}><Count value={shown} /> <small>{t('toSpend', { count: balance })}</small></h2>
        {balance ? <Button size="small" onPress={() => openPanel('rewards')}>{t('spend')}</Button> : null}
      </div>
      <i className="me-bar" style={{ '--share': Math.max(0.04, levelShare(level)) } as CSSProperties}><i /></i>
      <p><b>{now ? t('levelIs', { level: f.pick(now.name) }) : null}</b> <span>{level.toNext === null ? t('earned', { points: f.number(level.earned) }) : t('earnedOf', { points: f.number(level.earned), all: f.number(level.earned + level.toNext) })}</span></p>
      <p className="me-lead">{next && level.toNext !== null ? `${t('nextLevel', { level: f.pick(next.name), points: f.points(level.toNext) })} ` : ''}{t('levelWhy')}</p>
      {all ? (
        <ol className="me-ladder k-quick">
          {LEVELS.map((one) => (
            <li key={one.level} data-at={one.level < level.level ? 'done' : one.level === level.level ? 'now' : undefined} aria-current={one.level === level.level || undefined}>
              <span><PinShape size={38} /><b>{one.level}</b></span>
              <b>{f.pick(one.name)}</b>
              <small>{one.from ? f.points(one.from) : t('atStart')}</small>
            </li>
          ))}
        </ol>
      ) : <TextButton onPress={() => setAll(true)}>{t('allLevels')}</TextButton>}
    </section>
  );
}

/** The real numbers, the same that the server counts with. */
function Ways({ streak }: { streak?: Streak }) {
  const t = useT(copy);
  const ways = [
    [`+${POINTS.visit + POINTS.firstVisit}`, t('forFirst'), null],
    [`+${POINTS.visit}`, t('forNext'), t('forNextHow', { hours: TAP.againAfterHours })],
    [t('upTo', { points: POINTS.streakMax }), t('forWeeks'), streak?.weeks ? `${t('weeks', { count: streak.weeks })}. ${t(streak.thisWeek ? 'weekSafe' : 'weekDue')}` : t('weekStart')],
  ] as const;
  return (
    <Group title={t('ways')}>
      <ul className="me-ways">{ways.map(([points, text, more]) => <li key={text}><b>{points}</b><span>{text}{more ? <small>{more}</small> : null}</span></li>)}</ul>
    </Group>
  );
}

function Entry({ entry }: { entry: Visit }) {
  const { ledger } = glossary[useLocale()];
  const f = useFormat();
  const { venue } = entry;
  const t = useT(copy);
  const word = (why: Why) => (why === 'first' ? t('historyFirst') : ledger[why]);
  const why = entry.note || entry.reasons.map((reason, i) => (i ? word(reason).toLowerCase() : word(reason))).join(', ');
  return (
    <Wiersz start={venue ? <ZnakLokalu venue={venue} size={44} /> : <span className="me-coin" {...barwa(78)}><Icon name="coin" size={24} /></span>} end={f.points(entry.points, { sign: true })}
      sub={`${venue ? `${why}, ` : ''}${f.day(entry.at, { now: data.serverNow() })}`} {...(venue && { morph: `ledger-${entry.id}`, onPress: (press) => router.push('guest.venue', { venueId: venue.id }, press) })}>
      {venue?.name ?? why}
    </Wiersz>
  );
}

function History() {
  const t = useT(copy);
  const list = usePages('points.ledger', { limit: PAGE });
  if (list.status === 'loading') return <Wait rows={3} />;
  if (list.status === 'error') return <Problem onAgain={list.refetch} />;
  const rows = together(list.data.items);
  return (
    <Group title={t('history')} {...(!rows.length && { note: t('noHistory') })}>
      {rows.length ? <ul className="me-history" aria-label={t('history')}>{rows.map((entry) => <li key={entry.id} data-less={entry.points < 0 || undefined}><Entry entry={entry} /></li>)}</ul> : null}
      {list.hasMore || list.moreError ? <Button look="soft" busy={list.loadingMore} onPress={() => void list.loadMore()}>{t('older')}</Button> : null}
    </Group>
  );
}
