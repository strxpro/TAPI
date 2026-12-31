/** What the gallery of a venue is made of: its photographs, then its dishes that have one. */
import { useMemo } from 'react';
import { useQuery } from '../../api';
import type { Id, L10n, Photo as PhotoData } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { sampleOf } from '../../kit';
import { copy } from './copy';
import type { Shown } from './Head';

export interface Shot {
  photo: PhotoData;
  /** The name of the dish in it. */
  dish?: L10n;
}

const DISHES = 12;

/** The album first, the cover alone when that is all there is. */
export const photosOf = (venue: Pick<Shown, 'cover' | 'photos'>): readonly PhotoData[] => (venue.photos?.length ? venue.photos : venue.cover ? [venue.cover] : []);

export function useAlbum(venue: Shown | null | undefined): readonly Shot[] {
  const menu = useQuery('venues.menu', { venueId: venue?.id ?? '' }, { enabled: Boolean(venue?.hasMenu) });
  return useMemo(() => {
    if (!venue) return [];
    const photos = photosOf(venue);
    const known = new Set<Id>(photos.map((one) => one.ref));
    const dishes: Shot[] = (menu.data ?? []).flatMap((section) => section.items).flatMap(({ photo, name }) => {
      if (!photo || known.has(photo.ref)) return [];
      known.add(photo.ref);
      return [{ photo, dish: name }];
    });
    return [...photos.map((photo) => ({ photo })), ...dishes.slice(0, DISHES)];
  }, [venue, menu.data]);
}

/** Not a photograph of this very place: it says so, wherever it is shown. */
export const isMood = (photo: PhotoData): boolean => Boolean(photo.source) || sampleOf(photo.ref) !== null;

/** What stands under a photograph: the dish, whose it is, and that it shows another place. */
export function useCaption(): (shot: Shot) => string {
  const t = useT(copy);
  const f = useFormat();
  return ({ photo, dish }) => [dish ? f.pick(dish) : null, photo.source ? f.pick(photo.source.label) : isMood(photo) ? t('illustrative') : null, photo.source?.author ?? null].filter(Boolean).join(', ');
}
