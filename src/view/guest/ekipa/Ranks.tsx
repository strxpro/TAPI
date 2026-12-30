import { useRef, useState, type CSSProperties } from 'react';
import { LEVELS } from '../../config/business';
import { useMutation, useQuery, useSession } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Count, Empty, Eyebrow, Icon, Person, TextButton, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import { copy } from './copy';
import { useFlip } from './flip';
import { Refusal, Trouble, useWords } from './parts';

/** Who has been out the most. The tab and the screen of its own show the same thing. */
export function Ranks({ enabled = true }: { enabled?: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const me = useSession()?.me;
  const [period, setPeriod] = useState<'month' | 'all'>('month');
  const ranking = useQuery('friends.ranking', { period }, { keepPrevious: true, enabled });
  const friends = useQuery('friends.list', {}, { enabled });
  const points = useQuery('points.get', {}, { enabled });
  const update = useMutation('profile.update', {
    optimistic: (change, { privacy }) => change('session.get', (session) => (session.me ? { ...session, me: { ...session.me, privacy: { ...session.me.privacy, ...privacy } } } : session)),
  });
  const box = useRef<HTMLDivElement>(null);
  const rows = ranking.data?.rows ?? [];
  useFlip(box, rows.map(({ person }) => person.id).join());
  /** Equal points share a place. */
  const placeOf = (many: number) => 1 + rows.filter((row) => row.points > many).length;
  const levelOf = (id: string, mine: boolean) => (mine ? points.data?.level.level : friends.data?.find((one) => one.id === id)?.level);
  const visible = me?.privacy.inFriendsRanking ?? true;

  if (ranking.status === 'loading') return <Wait blocks={[0.8, 0.8, 0.8]} />;
  if (ranking.status === 'error') return <Trouble error={ranking.error} onAgain={() => void ranking.refetch()} />;
  if (rows.length === 1) return <Empty title={t('onlyYou')} next={{ name: words.buttons.invite, onPress: () => sheets.open('crew-invite', { kind: 'friend' }) }}>{t('onlyYouText')}</Empty>;
  return (
    <>
      <div className="cr-period">
        <Eyebrow>{t(period)}</Eyebrow>
        <TextButton onPress={() => setPeriod(period === 'month' ? 'all' : 'month')}>{t(period === 'month' ? 'all' : 'month')}</TextButton>
      </div>
      <div ref={box} className="cr-rows">
        {rows.map(({ person, points: many, me: mine }, i) => {
          const place = placeOf(many);
          const level = levelOf(person.id, mine);
          const title = LEVELS.find((one) => one.level === level)?.name;
          const label = t('place', { place, name: mine ? t('you') : person.name, points: f.points(many) });
          const inside = (
            <>
              <b className="cr-place" data-place={many > 0 && place <= 3 ? place : undefined}>{place}</b>
              <Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent />
              <span className="cr-main">
                <span className="cr-name"><strong>{mine ? t('you') : person.name}</strong>{place === 1 && many > 0 ? <Icon name="crown" size={16} /> : null}</span>
                {title ? <small>{f.pick(title)}</small> : null}
              </span>
              <span className="cr-points"><b><Count value={many} format={(n) => f.points(Math.round(n))} /></b>{level ? <small>{t('levelShort', { level })}</small> : null}</span>
            </>
          );
          const shared = { className: 'cr-row k-rise', 'data-flip': person.id, style: { '--turn': Math.min(i, 6) } as CSSProperties };
          return mine
            ? <div key={person.id} {...shared} data-me="" role="group" aria-label={label}>{inside}</div>
            : <button key={person.id} type="button" {...shared} data-press="" aria-label={label} onClick={() => sheets.open('crew-person', { personId: person.id })}>{inside}</button>;
        })}
      </div>
      <p className="cr-note">{t('rankNote')}</p>
      {me ? (
        <div className="cr-seen">
          <span><Icon name="eye" size={17} />{t(visible ? 'seen' : 'hidden')}</span>
          <TextButton disabled={update.busy} onPress={() => void update.run({ privacy: { inFriendsRanking: !visible } })}>{t(visible ? 'hide' : 'show')}</TextButton>
        </div>
      ) : null}
      <Refusal error={update.error} />
    </>
  );
}
