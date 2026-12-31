/** Whose stories there are now: places of the town and, for somebody signed in, friends. */
import { useMemo } from 'react';
import { data, useQuery, useSession } from '../../api';
import type { Circles, MomentRing, Photo, StoryRing } from '../../api/contract';
import type { City } from './data';
import { isSeen, useSeen } from './seen';

/** Places with something new first, then the newest. */
export function useRings(city: City): readonly StoryRing[] {
  const on = city.session?.flags.stories !== false;
  const all = useQuery('stories.list', city.args, { pollMs: city.active ? 60_000 : false, keepPrevious: true, enabled: on }).data;
  const seen = useSeen();
  return useMemo(() => {
    if (!on) return [];
    const now = data.serverNow();
    return (all ?? []).filter((ring) => ring.stories.some((story) => Date.parse(story.expiresAt) > now)).sort((a, b) => Number(isSeen(a, seen)) - Number(isSeen(b, seen)));
  }, [all, on, seen]);
}
export function useCircles(city: City): { mine: MomentRing | null; friends: readonly MomentRing[]; signedIn: boolean } {
  const signedIn = Boolean(useSession()?.me);
  const all: Circles | undefined = useQuery('moments.circles', {}, { pollMs: city.active ? 60_000 : false, keepPrevious: true, enabled: signedIn }).data;
  return useMemo(() => ({ mine: all?.mine ?? null, friends: (all?.circles ?? []).flatMap((one) => (one.of === 'friend' ? [one.ring] : [])), signedIn }), [all, signedIn]);
}
export const newestPhoto = (ring: StoryRing): Photo | null => [...ring.stories].reverse().find((story) => story.photo)?.photo ?? ring.venue.cover ?? null;
export const newestMoment = (ring: MomentRing): MomentRing['moments'][number] | undefined => [...ring.moments].reverse().find((one) => one.photo) ?? ring.moments.at(-1);
