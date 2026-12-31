import type { CSSProperties } from 'react';
import { data, useProblem, useQuery } from '../../api';
import type { WishCount } from '../../api/contract';
import { Big, Part, Way } from '../../biz/dzis/Sun';
import { WISH_LANGUAGES } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Offline, Problem, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Desk } from '../parts';
import { copy } from './copy';

const KINDS = [['city', 37], ['language', 293], ['venue', 355]] as const satisfies readonly (readonly [WishCount['kind'], number])[];

export default function Wishes(_: ScreenProps<'admin.wishes'>) {
  const t = useT(copy);
  const f = useFormat();
  const wishes = useQuery('admin.wishes.list');
  const problem = useProblem(wishes.error);
  const all = wishes.data ?? [];
  const total = all.reduce((sum, { people }) => sum + people, 0);
  const most = Math.max(1, ...all.map(({ people }) => people));
  const nameOf = ({ kind, value }: WishCount) => (kind === 'language' ? (WISH_LANGUAGES as Record<string, string>)[value] ?? value : value);
  return (
    <Desk
      name={t('title')}
      onClose={() => router.back()}
      top={wishes.data
        ? total ? <Big value={total} unit={t('unit', { count: total })} note={t('note')} share={0.7} /> : <div className="ap-none"><b>{t('empty')}</b><p>{t('emptyText')}</p></div>
        : wishes.error ? <div className="su-card">{wishes.error.code === 'offline' ? <Offline onAgain={wishes.refetch} /> : <Problem {...(problem && { title: problem.title })} onAgain={wishes.refetch}>{problem?.body}</Problem>}</div> : <Wait blocks={[2]} />}
    >
      {total ? KINDS.map(([kind, hue]) => {
        const rows = all.filter((one) => one.kind === kind);
        return rows.length ? (
          <Part key={kind} title={t(kind)} aside={f.number(rows.length)}>
            <ol className="ap-bars" {...barwa(hue)}>
              {rows.map((one) => (
                <li key={one.value} style={{ '--part': one.people / most } as CSSProperties}>
                  <b>{nameOf(one)}</b><strong aria-label={t('people', { count: one.people })}>{f.number(one.people)}</strong>
                  <small>{t('last', { when: f.relative(one.lastAt, { now: data.serverNow() }) })}</small>
                </li>
              ))}
            </ol>
          </Part>
        ) : null;
      }) : null}
      <Way icon="pin" hue={37} sub={t('fillText')} onPress={(press) => router.push('admin.venue-file', {}, press)}>{t('fill')}</Way>
    </Desk>
  );
}
