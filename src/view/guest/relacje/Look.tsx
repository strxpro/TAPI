/**
 * A story as its guest sees it, made small and still: the same classes as in Show.tsx, the same picture in the same frame, the same
 * words and the same button. Whoever writes one looks at this, before it goes out and after. What the button opens is decided here
 * too, so that both sides read it from one place.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { StoryAction, VenueKind, VenueRef } from '../../api/contract';
import { Button, Nazwa, ZnakLokalu, type IconName } from '../../kit';
import { useT } from '../../i18n/core';
import { barwa } from '../../theme';
import { copy } from './show-copy';
import './show.css';

export type Goal = StoryAction['to'] | 'venue';
export const goalOf = (action: StoryAction | null): Goal => action?.to ?? 'venue';
const ICONS: Record<Goal, IconName> = { menu: 'fork', offer: 'ticket', event: 'calendar', venue: 'pin' };
/** What the button says and shows. A theatre has tickets and a shop has goods where the others have a menu. */
export function useGoal(goal: Goal, kind: VenueKind): { icon: IconName; word: string } {
  const t = useT(copy);
  if (goal === 'menu' && kind === 'culture') return { icon: 'ticket', word: t('seeTickets') };
  if (goal === 'menu' && kind === 'shop') return { icon: 'box', word: t('seeShelf') };
  return { icon: ICONS[goal], word: t(goal === 'menu' ? 'seeMenu' : goal === 'offer' ? 'seeOffer' : goal === 'event' ? 'seeEvent' : 'seeVenue') };
}

export function Arrow() {
  return <svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true"><path d="M2.5 8L11 2.4 19.5 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** As high as its box: how wide follows from the screen it stands for. `picture`: a photo, a film or nothing, and then the words stand on the colour. */
export function StoryLook({ venue, text, goal, when, picture, children }: { venue: VenueRef; text: string; goal: Goal; when: string; picture: ReactNode; /** Lies over it in full size. */ children?: ReactNode }) {
  const t = useT(copy);
  const { icon, word } = useGoal(goal, venue.kind);
  const box = useRef<HTMLDivElement>(null);
  const low = useRef<HTMLElement>(null);
  const [fit, setFit] = useState({ w: 390, h: 844, k: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    const frame = el?.closest('.frame');
    if (!el || !frame || !low.current) return;
    const foot = low.current;
    const measure = () => {
      // What the menu at the bottom covers is not seen here either.
      const { clientWidth: w, clientHeight: h } = frame;
      setFit({ w, h, k: el.clientHeight / (h - parseFloat(getComputedStyle(foot).paddingBottom) + 20) });
    };
    measure();
    const see = new ResizeObserver(measure);
    see.observe(el);
    see.observe(frame);
    return () => see.disconnect();
  }, []);
  return (
    <div ref={box} className="s-look" style={{ '--w': `${fit.w}px`, '--h': `${fit.h}px`, '--k': fit.k } as CSSProperties}>
      <div className="s-show" data-plain={picture ? undefined : ''} {...barwa(venue)}>
        <div className="s-room"><div className="s-pane" data-at="now" data-plain={picture ? undefined : ''} {...barwa(venue)}>{picture ?? <div className="s-plain"><Nazwa as="h2" max={64} lines={6}>{text || venue.name}</Nazwa></div>}</div></div>
        <header className="s-head" inert>
          <div className="s-bars"><i><b style={{ transform: 'scaleX(.4)' }} /></i></div>
          <div><span className="s-who"><ZnakLokalu venue={venue} size={44} /><span><b>{venue.name}</b><small>{when}</small></span></span></div>
        </header>
        <footer ref={low} className="s-low" inert>
          {picture && text ? <p className="s-text">{text}</p> : null}
          <div className="s-do"><Button icon={icon}>{word}</Button></div>
          <span className="s-way"><Arrow />{t('way')}</span>
        </footer>
      </div>
      {children}
    </div>
  );
}
