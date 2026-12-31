/** What the gallery of a venue is made of: its photographs, then its dishes that have one. */
import { useMemo } from 'react';
import { useQuery } from '../../api';
import type { Id, L10n, Photo as PhotoData } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { sampleOf, useReach } from '../../kit';
import { copy } from './copy';
import type { Shown } from './Head';

export interface Shot {
  photo: PhotoData;
  /** The name of the dish in it. */
  dish?: L10n;
}

const DISHES = 12;

/** The album first, the cover alone when that is all there is. A photograph the net does not give now is not in it. */
export const photosOf = (venue: Pick<Shown, 'cover' | 'photos'>): readonly PhotoData[] => (venue.photos?.length ? venue.photos : venue.cover ? [venue.cover] : []);

/** The menu as it can be shown now: a dish whose photograph does not come is a dish without one, so it shows the thing it is. */
export function useDishes(venueId: Id, enabled = true) {
  const menu = useQuery('venues.menu', { venueId }, { enabled });
  const reach = useReach();
  const data = useMemo(() => menu.data?.map((section) => ({ ...section, items: section.items.map((dish) => (!dish.photo || reach(dish.photo) ? dish : { ...dish, photo: null })) })), [menu.data, reach]);
  return { ...menu, ...(data && { data }) } as typeof menu;
}

export function useAlbum(venue: Shown | null | undefined): readonly Shot[] {
  const menu = useDishes(venue?.id ?? '', Boolean(venue?.hasMenu));
  const reach = useReach();
  return useMemo(() => {
    if (!venue) return [];
    const names = new Map<Id, L10n>();
    const pictured = (menu.data ?? []).flatMap((section) => section.items).flatMap(({ photo, name }) => {
      if (!photo || names.has(photo.ref)) return [];
      names.set(photo.ref, name);
      return [photo];
    });
    const photos = photosOf(venue).filter(reach);
    const known = new Set<Id>(photos.map((one) => one.ref));
    const dishes = pictured.filter((photo) => !known.has(photo.ref)).slice(0, DISHES);
    return [...photos, ...dishes].map((photo) => ({ photo, dish: names.get(photo.ref) }));
  }, [venue, menu.data, reach]);
}

/** Not a photograph of this very place: it says so, wherever it is shown. */
export const isMood = (photo: PhotoData): boolean => (photo.source ? photo.source.kind !== 'place' : sampleOf(photo.ref) !== null);

/** What stands under a photograph: the dish, and what it is or that it shows another place. Whose it is says `Credit`. */
export function useCaption(): (shot: Shot) => string {
  const t = useT(copy);
  const f = useFormat();
  return ({ photo, dish }) => [dish ? f.pick(dish) : null, photo.source ? f.pick(photo.source.label) : isMood(photo) ? t('illustrative') : null].filter(Boolean).join(', ');
}
