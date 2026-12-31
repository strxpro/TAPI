import type { Id } from '../../api/contract';
import { data, usePages } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Wait } from '../../kit';
import { Part } from '../dzis/Sun';
import { Trouble } from '../dzis/venue';
import { copy } from './copy';
import './odbierz.css';

/** What went over the counter, newest first: the question „was it already given?” has an answer without anybody's help. `most`: only the first few. */
export function Recent({ venueId, today = 0, most }: { venueId: Id; today?: number; most?: number }) {
  const t = useT(copy);
  const f = useFormat();
  const list = usePages('biz.redeem.recent', { venueId });
  if (list.status === 'error') return most ? null : <Trouble error={list.error} onAgain={list.refetch} />;
  if (list.status !== 'ready') return <Wait blocks={[0.4, 0.7, 0.7]} />;
  if (!list.data.items.length) return null;
  return (
    <Part title={t('recent')} aside={today ? t('today', { count: today }) : undefined}>
      <ul className="od-recent">
        {list.data.items.slice(0, most).map(({ id, at, title, by }) => (
          <li key={id}><b>{f.pick(title)}</b><small>{[f.moment(at, { now: data.serverNow() }), by].filter(Boolean).join(' · ')}</small></li>
        ))}
      </ul>
      {list.hasMore && !most ? <Button look="soft" busy={list.loadingMore} onPress={() => void list.loadMore()}>{t('more')}</Button> : null}
    </Part>
  );
}
