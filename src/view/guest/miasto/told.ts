/** Whose stories there are now: places of the town and, for somebody signed in, friends. */
import { useMemo } from 'react';
import { data, useQuery, useSession, useTown } from '../../api';
import type { Circles, Id, MomentRing, Photo, Story, StoryRing } from '../../api/contract';
import type { City } from './data';
import { isSeen, useSeen } from './seen';

/** Places with something new first, then the newest. */
export function useRings(city: City): readonly StoryRing[] {
  const on = city.session?.flags.stories !== false;
  const all = useQuery('stories.list', { town: city.town.id }, { pollMs: city.active ? 60_000 : false, keepPrevious: true, enabled: on }).data;
  const seen = useSeen();
  return useMemo(() => {
    if (!on) return [];
    const now = data.serverNow();
    return (all ?? []).filter((ring) => ring.stories.some((story) => Date.parse(story.expiresAt) > now)).sort((a, b) => Number(isSeen(a, seen)) - Number(isSeen(b, seen)));
  }, [all, on, seen]);
}
export const liveOf = (ring: StoryRing): Story[] => ring.stories.filter((story) => Date.parse(story.expiresAt) > data.serverNow());

export interface Relacja {
  ring: StoryRing;
  /** How many stories there are now. */
  parts: number;
  /** How many of them this person has not seen, on this phone or anywhere. */
  fresh: number;
}
/** The story of one place of this town, or `null`. Everybody asks the same question, so a list of forty asks it once. */
export function useRelacja(venueId: Id): Relacja | null {
  const { town } = useTown();
  const on = useSession()?.flags.stories !== false;
  const all = useQuery('stories.list', { town: town.id }, { pollMs: false, keepPrevious: true, enabled: on }).data;
  const seen = useSeen();
  return useMemo(() => {
    const ring = on ? all?.find((one) => one.venue.id === venueId) : undefined;
    const live = ring ? liveOf(ring) : [];
    return ring && live.length ? { ring, parts: live.length, fresh: live.filter((story) => !story.seen && !seen.includes(story.id)).length } : null;
  }, [all, on, venueId, seen]);
}
export function useCircles(city: City): { mine: MomentRing | null; friends: readonly MomentRing[]; signedIn: boolean } {
  const signedIn = Boolean(useSession()?.me);
  const all: Circles | undefined = useQuery('moments.circles', {}, { pollMs: city.active ? 60_000 : false, keepPrevious: true, enabled: signedIn }).data;
  return useMemo(() => ({ mine: all?.mine ?? null, friends: (all?.circles ?? []).flatMap((one) => (one.of === 'friend' ? [one.ring] : [])), signedIn }), [all, signedIn]);
}
export const newestPhoto = (ring: StoryRing): Photo | null => [...ring.stories].reverse().find((story) => story.photo)?.photo ?? ring.venue.cover ?? null;
export const newestMoment = (ring: MomentRing): MomentRing['moments'][number] | undefined => [...ring.moments].reverse().find((one) => one.photo) ?? ring.moments.at(-1);
