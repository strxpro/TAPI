/**
 * The ring of a place that has a story now. Put it beside its photograph or its sign, in an element with `position: relative`:
 *   <Halo venue={venue} size={64} />                    around a pin
 *   <Halo venue={venue} size={40} shape="znak" />       around a logo
 *   <Halo venue={venue} size={300} tall={1.3} go />     with „▶ 3” on the shoulder, which opens the story out of the photograph
 * Nothing is drawn when the place has no story, so nobody has to ask first.
 */
import type { VenueRef } from '../../api/contract';
import { feel, Otoczka, pressOf, type OtoczkaProps, type Press } from '../../kit';
import { useT } from '../../i18n/core';
import { router } from '../../shell/app';
import { useRelacja } from './told';
import { words } from './words';

export interface HaloProps extends Pick<OtoczkaProps, 'size' | 'tall' | 'shape' | 'line' | 'gap' | 'late'> {
  venue: Pick<VenueRef, 'id' | 'name'>;
  /** On this ground the pieces keep away from its colour. By itself: the page is quiet, all colours may be used. */
  ground?: OtoczkaProps['hue'];
  /** The button on the shoulder. A function: what the story grows out of; without it: the button itself. */
  go?: boolean | (() => Element | null);
  /** A touch on the picture itself opens the story, beside it the place: for a list. */
  tap?: boolean;
  /** Where on the screen: the ball runs once a visit for each. */
  spot?: string;
}

export function Halo({ venue, ground, go, tap, spot = 'any', ...looks }: HaloProps) {
  const t = useT(words);
  const told = useRelacja(venue.id);
  if (!told) return null;
  const label = t('storyOfVenue', { name: venue.name });
  return (
    <>
      <Otoczka
        {...looks} parts={told.parts} fresh={told.fresh} hue={ground} runs={`${spot}-${venue.id}`}
        go={go ? { label, onPress: (press) => openStory(venue.id, press, typeof go === 'function' ? go() : null) } : undefined}
      />
      {tap ? <button type="button" className="otoczka-tap" data-press="" data-pin="" data-morph={`story-${venue.id}`} aria-label={label} onClick={(event) => { feel('rosnie'); router.push('guest.stories', { venueId: venue.id }, pressOf(event, event.currentTarget, `story-${venue.id}`)); }} /> : null}
    </>
  );
}

/** The story grows out of `from` (the photograph of the place) and goes back into it. */
export function openStory(venueId: string, press: Press, from: Element | null): void {
  const holder = from?.closest<HTMLElement>('[data-morph]');
  const id = holder?.dataset.morph;
  if (!from || !id) return void router.push('guest.stories', { venueId });
  const { x, y, width, height } = from.getBoundingClientRect();
  router.push('guest.stories', { venueId }, { ...press, morph: { id, rect: { x, y, width, height } } });
}
