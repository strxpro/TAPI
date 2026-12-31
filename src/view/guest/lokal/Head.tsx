/**
 * The top of the page of a venue: its colour, its logo and name, and its photograph in a frame whose tip fits the card
 * below. While the page is scrolled the logo stays: it slides into the bar beside the small name, and comes back.
 */
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import type { VenueCard, VenueDetail } from '../../api/contract';
import { feel } from '../../feel/feel';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Icon, IconButton, Nazwa, ZnakLokalu, zoom } from '../../kit';
import { pressOf } from '../../kit/press';
import { calm, clamp, lerp } from '../../motion';
import { router, sheets } from '../../shell/app';
import { Halo, openStory } from '../miasto/Halo';
import { useAlbum } from './album';
import { copy } from './copy';
import { InFrame } from './InFrame';
import { useKeep } from './parts';

export type Shown = VenueCard & Partial<VenueDetail>;

/** The logo at the top of the page, and in the bar. */
export const LOGO = { big: 80, small: 40 } as const;
/** A long name takes more lines rather than smaller letters. Its room is the same at every size of text, so the letters are too. */
const LONG = 58;
/** From the left edge: under the name, and beside the way back. */
const AT = { big: 20, small: 70 } as const;

/** Follows the page without rendering: the logo travels sideways and gets smaller, the bar turns to paper over the card. */
function useTravel(box: RefObject<HTMLDivElement | null>, live: boolean) {
  const logo = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  useLayoutEffect(() => {
    const view = box.current;
    if (!view || !live) return;
    let way = 60;
    let paper = 400;
    let state = '';
    /** Where every sheet of the poster begins, and which of them the bar has the colour of. */
    let floors: { at: number; el: HTMLElement }[] = [];
    let under: HTMLElement | undefined;
    const dress = (floor: HTMLElement | undefined) => {
      under = floor;
      const plate = bar.current?.firstElementChild as HTMLElement | null | undefined;
      if (!plate) return;
      for (const name of ['data-paint', 'data-hue']) {
        const value = floor?.getAttribute(name);
        if (value) plate.setAttribute(name, value);
        else plate.removeAttribute(name);
      }
    };
    const draw = () => {
      const s = view.scrollTop;
      const p = clamp(s / way, 0, 1);
      const q = calm() ? Number(p > 0.5) : p;
      if (logo.current) logo.current.style.transform = `translateX(${lerp(AT.big, AT.small, q).toFixed(1)}px) scale(${lerp(1, LOGO.small / LOGO.big, q).toFixed(4)})`;
      const floor = s >= paper ? floors.findLast((one) => one.at <= s)?.el : undefined;
      if (floor !== under) dress(floor);
      const next = `${p >= 1 ? 'away' : ''} ${s >= paper ? 'paper' : ''}`;
      if (next === state) return;
      state = next;
      bar.current?.toggleAttribute('data-away', p >= 1);
      bar.current?.toggleAttribute('data-paper', s >= paper);
      setAway(p >= 1);
    };
    const measure = () => {
      const top = view.getBoundingClientRect().top - view.scrollTop;
      const stuck = Number.parseFloat(getComputedStyle(logo.current ?? view).top) || 0;
      const place = logo.current?.previousElementSibling;
      if (place) way = Math.max(24, place.getBoundingClientRect().bottom - top - stuck);
      const high = bar.current?.firstElementChild?.getBoundingClientRect().height ?? 60;
      if (card.current) paper = card.current.getBoundingClientRect().top - top - high;
      floors = [...(card.current?.querySelectorAll<HTMLElement>(':scope > .l-floor') ?? [])].map((el) => ({ el, at: el.offsetTop + (card.current?.offsetTop ?? 0) - high }));
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(view);
    if (card.current?.previousElementSibling) watch.observe(card.current.previousElementSibling);
    // Parts come one after another, and open: every sheet below them moves.
    if (card.current) watch.observe(card.current);
    view.addEventListener('scroll', draw, { passive: true });
    return () => {
      watch.disconnect();
      view.removeEventListener('scroll', draw);
    };
  }, [box, live]);
  return { logo, bar, card, away };
}

export function Head({ venue, box, travel }: { venue: Shown; box: RefObject<HTMLDivElement | null>; travel: ReturnType<typeof useTravel> }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const { keep, on } = useKeep(venue);
  const frame = useRef<HTMLButtonElement>(null);
  const { logo, bar } = travel;
  const photos = venue.photos?.length ?? 0;
  const inGallery = useAlbum(venue).length;
  const front = venue.cover ?? venue.photos?.[0] ?? null;
  // A photo that has only just come must not be asked for by the first touch of a hurried finger.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(photos > 0), [photos]);
  const told = venue.stories !== 'none';
  const tell = (event: MouseEvent<HTMLElement>) => {
    feel('rosnie');
    openStory(venue.id, pressOf(event, event.currentTarget), frame.current);
  };
  return (
    <>
      <div ref={bar} className="l-bar">
        <div>
          <IconButton icon="back" look="glass" label={w.buttons.back} onPress={() => void router.back()} />
          <div className="l-bar-name" aria-hidden="true" onClick={() => box.current?.scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' })}><Nazwa as="b" max={23} lines={2} height={46}>{venue.name}</Nazwa></div>
          <IconButton icon="more" look="glass" label={t('more3')} onPress={() => sheets.open('venue-more', { venueId: venue.id })} />
          <IconButton icon="bookmark" look="glass" on={on} label={t(on ? 'saved' : 'save')} onPress={keep} />
          <i /><i />
        </div>
      </div>
      <div className="l-top" />
      <div ref={logo} className="l-travel"><span className="l-logo" data-share="logo" data-told={told || undefined} onClick={told ? tell : undefined}><ZnakLokalu venue={venue} size={LOGO.big} rim /></span><Halo venue={venue} size={LOGO.big} shape="znak" ground={venue} spot="card" go={() => frame.current} /></div>
      <div className="l-title" data-told={told || undefined} data-share="name"><Nazwa as="h1" max={(venue.name.length > 14 ? LONG : 92) / zoom()} lines={3} height={96}>{venue.name}</Nazwa></div>
      <button
        ref={frame} type="button" className="l-frame" data-press="" data-share="photo" data-morph={`photo-${venue.id}-0`} aria-label={t('photosOf', { name: venue.name })} disabled={!ready}
        onClick={(event) => router.push('guest.photos', { venueId: venue.id }, pressOf(event, event.currentTarget, `photo-${venue.id}-0`))}
      >
        <InFrame photo={front} kind={venue.kind} alive />
        {inGallery > 1 ? <span className="l-count"><Icon name="image" size={16} weight={2.1} />{inGallery}</span> : null}
      </button>
    </>
  );
}
export { useTravel };
