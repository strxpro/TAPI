import { useMemo } from 'react';
import type { Photo as PhotoData } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Photo } from '../../kit';
import { pressOf } from '../../kit/press';
import { router } from '../../shell/app';
import type { Shown } from './Head';
import { copy } from './copy';

/** The photographs of a venue: the album first, the cover alone when that is all there is. */
export const photosOf = (venue: Pick<Shown, 'cover' | 'photos'>): readonly PhotoData[] => (venue.photos?.length ? venue.photos : venue.cover ? [venue.cover] : []);

/** The gallery on the page: photographs in frames, one of them always cut by the edge. The first one hangs at the top already. */
export function Frames({ venue }: { venue: Shown }) {
  const t = useT(copy);
  const photos = useMemo(() => photosOf(venue), [venue]);
  if (photos.length < 2) return null;
  return (
    <section className="l-part" data-part="photos">
      <h2>{t('photos')}</h2>
      <div className="l-frames" role="list" data-one={photos.length === 2 || undefined}>
        {photos.map((photo, i) => i === 0 ? null : (
          <span key={photo.id} role="listitem">
            <button
              type="button" data-press="" data-morph={`photo-${venue.id}-${i}`} aria-label={t('photo', { at: i + 1, all: photos.length })}
              style={{ aspectRatio: String(Math.min(1.25, Math.max(0.74, photo.width / photo.height))) }}
              onClick={(event) => router.push('guest.photos', { venueId: venue.id, at: i }, pressOf(event, event.currentTarget, `photo-${venue.id}-${i}`))}
            >
              <span data-share="photo"><Photo photo={photo} radius={0} style={{ width: '100%', height: '100%' }} /></span>
            </button>
          </span>
        ))}
      </div>
    </section>
  );
}
