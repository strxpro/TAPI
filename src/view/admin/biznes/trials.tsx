import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePages, useQuery } from '../../api';
import type { AdminVenueRow, Id, Iso } from '../../api/contract';

export interface Trial {
  venue: AdminVenueRow;
  /** `null` until the card of the venue has been read. */
  until: Iso | null;
}

/**
 * Venues on a trial with the day it ends. The contract gives that day only in the full card of a venue, so
 * every trial is asked for once; `probes` has to be rendered for that and draws nothing.
 */
export function useTrials(): { rows: Trial[]; probes: ReactNode; loading: boolean; error: unknown; again(): void } {
  const pro = usePages('admin.venues.list', { plan: 'pro', limit: 50 });
  const [ends, setEnds] = useState<Record<Id, Iso | null>>({});
  const tell = useCallback((id: Id, until: Iso | null) => setEnds((before) => (before[id] === until ? before : { ...before, [id]: until })), []);
  const { hasMore, loadMore, loadingMore, moreError } = pro;
  useEffect(() => {
    if (hasMore && !loadingMore && !moreError) void loadMore();
  }, [hasMore, loadMore, loadingMore, moreError]);
  const venues = (pro.data?.items ?? []).filter(({ planBy }) => planBy === 'trial');
  const rows = venues.map((venue) => ({ venue, until: ends[venue.id] ?? null })).sort((a, b) => ((a.until ?? '9') < (b.until ?? '9') ? -1 : 1));
  return { rows, probes: venues.map(({ id }) => <Probe key={id} venueId={id} tell={tell} />), loading: pro.status === 'loading', error: pro.status === 'error' ? pro.error : null, again: pro.refetch };
}

function Probe({ venueId, tell }: { venueId: Id; tell(id: Id, until: Iso | null): void }) {
  const until = useQuery('admin.venues.get', { venueId }, { staleMs: 300_000 }).data?.plan.until;
  useEffect(() => {
    if (until !== undefined) tell(venueId, until);
  }, [until, venueId, tell]);
  return null;
}
