import { useRef, useState, type CSSProperties } from 'react';
import { LEVELS } from '../../config/business';
import { useMutation, useQuery, useSession } from '../../api';
import type { FriendsRanking } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Count, Empty, feel, Icon, Person, pressOf, Segments, SwitchRow, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { copy } from './copy';
import { useFlip } from './flip';
import { openFriend } from './go';
import { firstName, Refusal, Trouble, useWords } from './parts';
import { words } from './words';

type Row = FriendsRanking['rows'][number];
/** Equal points share a place. */
const placeIn = (rows: readonly Row[], many: number) => 1 + rows.filter((row) => row.points > many).length;
/** Gold, silver and bronze of our own palette. */
const STEP_HUE = [92, 232, 37] as const;
/** On the yellow page of the ranking the first one is not yellow. */
const BEST_HUE = [355, 232, 37] as const;

/** The three best of the month on their steps: the way to the whole ranking. */
export function Podium() {
  const t = useT(words);
  const f = useFormat();
  const rows = useQuery('friends.ranking', { period: 'month' }).data?.rows ?? [];
  if (rows.length < 2 || !rows[0]?.points) return null;
  const best = rows.slice(0, 3);
  const mine = rows.find(({ me }) => me);
  // The winner stands in the middle.
  const order = best.length === 3 ? [1, 0, 2] : [0, 1];
  return (
    <button type="button" className="zn-podium" data-press="" data-morph="ranking" onClick={(event) => { feel('rosnie'); router.push('guest.ranking', {}, pressOf(event, event.currentTarget, 'ranking')); }}>
      <span className="zn-podium-head"><b>{t('ranking')}<i>{t('earnedMonth')}</i></b><small>{mine ? t('youAreIn', { place: placeIn(rows, mine.points) }) : t('thisMonth')}</small><Icon name="next" size={20} weight={2.8} /></span>
      <span className="zn-steps" aria-hidden="true">
        {order.map((i) => {
          const { person, me, points } = best[i]!;
          const place = placeIn(rows, points);
          return <span key={person.id} data-place={place} {...barwa(STEP_HUE[Math.min(place, 3) - 1]!)}><Person name={person.name} id={person.id} avatar={person.avatar} size={place === 1 ? 58 : 46} silent /><small>{me ? t('you') : firstName(person.name)}</small><i><b>{place}</b>{f.points(points)}</i></span>;
        })}
      </span>
    </button>
  );
}

/** Who has been out the most. */
export function Ranks({ enabled = true }: { enabled?: boolean }) {
  const t = useT(copy);
  const n = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const w = useWords();
  const me = useSession()?.me;
  const [period, setPeriod] = useState<'month' | 'all'>('month');
  const ranking = useQuery('friends.ranking', { period }, { keepPrevious: true, enabled });
  const update = useMutation('profile.update', {
    optimistic: (change, { privacy }) => change('session.get', (session) => (session.me ? { ...session, me: { ...session.me, privacy: { ...session.me.privacy, ...privacy } } } : session)),
  });
  const box = useRef<HTMLDivElement>(null);
  const rows = ranking.data?.rows ?? [];
  useFlip(box, rows.map(({ person }) => person.id).join());
  const visible = me?.privacy.inFriendsRanking ?? true;

  if (ranking.status === 'loading') return <Wait blocks={[0.8, 0.8, 0.8]} />;
  if (ranking.status === 'error') return <Trouble error={ranking.error} onAgain={() => void ranking.refetch()} />;
  if (rows.length === 1) return <Empty title={t('onlyYou')} next={{ name: w.buttons.invite, onPress: () => sheets.open('crew-invite', { kind: 'friend' }) }}>{t('onlyYouText')}</Empty>;
  return (
    <>
      <Segments label={t('ranking')} value={period} onChange={setPeriod} options={[{ id: 'month', name: t('month') }, { id: 'all', name: t('all') }]} />
      <p className="zn-note">{n(period === 'month' ? 'earnedNote' : 'earnedAllNote')}</p>
      <div ref={box} className="zn-ranks">
        {rows.map(({ person, points: many, me: mine, level, places }, i) => {
          const place = placeIn(rows, many);
          const title = LEVELS.find((one) => one.level === level)?.name;
          const name = mine ? t('you') : person.name;
          return (
            <button key={person.id} type="button" className="zn-rank k-rise" data-flip={person.id} data-me={mine || undefined} data-top={many > 0 && place <= 3 ? place : undefined} style={{ '--turn': Math.min(i, 6) } as CSSProperties} {...barwa(many > 0 && place <= 3 ? BEST_HUE[place - 1]! : { id: person.id })} data-press="" aria-label={t('place', { place, name, points: f.points(many) })}
              onClick={(event) => { feel('rosnie'); if (mine) router.push('guest.points', {}, pressOf(event, event.currentTarget)); else openFriend(person.id, pressOf(event, event.currentTarget)); }}>
              <b className="zn-place">{place}</b>
              <Person name={person.name} id={person.id} avatar={person.avatar} size={place === 1 && many > 0 ? 62 : 48} silent />
              <span className="zn-row-main"><b>{name}{place === 1 && many > 0 ? <Icon name="crown" size={17} weight={2.4} /> : null}</b><small>{[places === null || places === undefined ? null : counted(locale, places, 'place'), title ? f.pick(title) : null].filter(Boolean).join(', ')}</small></span>
              <strong><Count value={many} format={(value) => f.points(Math.round(value))} /></strong>
            </button>
          );
        })}
      </div>
      {me ? <SwitchRow icon="eye" sub={n('inRankingText')} value={visible} disabled={update.busy} onChange={(next) => void update.run({ privacy: { inFriendsRanking: next } })}>{n('inRanking')}</SwitchRow> : null}
      <Refusal error={update.error} />
    </>
  );
}
