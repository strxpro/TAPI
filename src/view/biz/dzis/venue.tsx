/** Which venue the business world is about, and what to do when it is taken away. Shared by the daily screens. */
import { useEffect, useRef, type ReactNode } from 'react';
import type { ApiError, BizVenueRef, Id } from '../../api/contract';
import { data, isApiError, useProblem, useQuery } from '../../api';
import { defineCopy, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Offline, Problem, say, Text } from '../../kit';
import { useVenueId, worlds } from '../../shell/app';

const copy = defineCopy({
  pl: { lost: 'Nie masz już dostępu do tego lokalu' },
  en: { lost: 'You no longer have access to this venue' },
  it: { lost: 'Non hai più accesso a questo locale' },
});

export interface Here {
  id: Id | null;
  /** `undefined` while the list is on its way, and for an admin who only looks in. */
  venue: BizVenueRef | undefined;
  mine: readonly BizVenueRef[];
  owner: boolean;
  status: 'loading' | 'ready' | 'error';
  error: ApiError | null;
  again(): void;
}

export function useHere(): Here {
  const id = useVenueId();
  const list = useQuery('biz.venues.mine');
  const mine = list.data ?? [];
  const own = mine.find((venue) => venue.id === id);
  // The admin inside somebody else's venue: it is not on the admin's own list.
  const visited = useQuery('biz.venue.get', { venueId: id ?? '' }, { enabled: list.status === 'ready' && id !== null && own === undefined });
  useEffect(() => {
    if (list.data) worlds.keepVenue(list.data);
  }, [list.data]);
  const venue = own ?? (id && visited.data?.id === id ? visited.data : undefined);
  const looking = list.status === 'ready' && id !== null && !own;
  return {
    id, venue, mine, owner: venue?.role === 'owner', status: looking ? visited.status : list.status, error: looking ? visited.error : list.error,
    again: () => {
      list.refetch();
      if (looking) visited.refetch();
    },
  };
}

/** Removed from the team in the middle of work: say it once and read again what is still mine. */
export function useLostAccess(error: ApiError | null | undefined): void {
  const t = useT(copy);
  const told = useRef<ApiError | null>(null);
  useEffect(() => {
    if (!error || told.current === error || !isApiError(error, 'not_allowed') || error.details.reason !== 'role') return;
    told.current = error;
    say(t('lost'), { urgent: true });
    data.refreshAll();
  }, [error, t]);
}

/** Nothing to show: no network, or a refusal said in words. */
export function Trouble({ error, onAgain, height }: { error: ApiError | null; onAgain(): void; height?: number }) {
  const problem = useProblem(error, data.serverNow());
  const words = glossary[useLocale()];
  useLostAccess(error);
  const size = height === undefined ? {} : { height };
  if (isApiError(error, 'offline')) return <Offline onAgain={onAgain} {...size} />;
  return (
    <Problem title={problem?.title} {...size} next={{ name: words.buttons[problem?.retry ? 'retry' : 'refresh'], onPress: onAgain }}>
      {problem?.body}
    </Problem>
  );
}

/** A sentence that appears because something went wrong: read out at once. */
export const Alert = ({ children, middle = false }: { children: ReactNode; middle?: boolean }) => (
  <div role="alert" style={{ padding: '4px 16px 6px' }}><Text kind="small" read {...(middle && { align: 'middle' as const })}>{children}</Text></div>
);
