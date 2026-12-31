/** What a capsule says about itself in one line, and what it is waiting for. */
import { data } from '../../api';
import type { CapsuleCard } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { copy } from './copy';

const DAY = 86_400_000;

export function useSaid(): (capsule: CapsuleCard) => { line: string; /** Whole days left, `null` when it is not a day that it waits for. */ days: number | null; who: string } {
  const t = useT(copy);
  const f = useFormat();
  return (one) => {
    const now = data.serverNow();
    const days = one.opens.on === 'date' ? Math.max(0, f.daysAway(one.opens.date, { now })) : null;
    const others = one.people.filter(({ me }) => !me).map(({ person }) => person.name.split(' ')[0]);
    const who = others.length ? t('withThem', { names: others.length > 2 ? `${others.slice(0, 2).join(', ')} +${others.length - 2}` : others.join(', ') }) : t('justYou');
    const line = one.state === 'filling' ? t('fills', { count: one.closesAt ? Math.max(1, Math.ceil((Date.parse(one.closesAt) - now) / DAY)) : 1 })
      : one.state === 'ready' ? t('isReady')
        : one.state === 'opened' ? t('wasOpened', { date: f.date(one.openedAt ?? one.opensAt) })
          : one.opens.on === 'date' ? t('opensOn', { date: f.date(one.opens.date) }) : t('opensThere', { venue: one.opens.venue.name });
    return { line, days, who };
  };
}
