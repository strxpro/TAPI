/**
 * The top right corner of the glass. On the tabs the face stands at the edge and search beside it; where there is no
 * face, search glides to the edge. Always the same two places, a page scrolls under them. The ring is the way to the next
 * level.
 */
import { memo, useRef } from 'react';
import { useQuery } from '../api';
import { useMedia } from '../api/hooks';
import type { LevelProgress, Session } from '../api/contract';
import { LEVELS } from '../config/business';
import { feel } from '../feel/feel';
import { defineCopy, useT } from '../i18n/core';
import { Icon } from '../kit/icons';
import { barwa } from '../theme';
import { openPanel, sheets, worlds } from './app';
import { preloadCard, preloadSheet, type World } from './routes';
import './corner.css';

const copy = defineCopy({
  pl: { open: 'Twoje konto', unread: 'Masz nowe powiadomienia', guest: 'Gość', search: 'Szukaj', city: 'Na miasto', cityShort: 'Miasto' },
  en: { open: 'Your account', unread: 'You have new notifications', guest: 'Guest', search: 'Search', city: 'To town', cityShort: 'Town' },
  it: { open: 'Il tuo account', unread: 'Hai nuove notifiche', guest: 'Ospite', search: 'Cerca', city: 'In città', cityShort: 'Città' },
});

/** How far between two levels, 0 to 1. */
export function levelShare({ level, earned, toNext }: LevelProgress): number {
  if (toNext === null) return 1;
  const from = LEVELS.find((one) => one.level === level)?.from ?? 0;
  const done = Math.max(0, earned - from);
  return done + toNext > 0 ? done / (done + toNext) : 0;
}
/** The points of the person, wherever the frame shows them. */
export const usePoints = (session: Session | undefined) => useQuery('points.get', {}, { enabled: Boolean(session?.me?.termsAccepted) }).data;

export function Face({ session, share }: { session: Session | undefined; share: number }) {
  const t = useT(copy);
  const me = session?.me;
  const { url, error } = useMedia(me?.avatar ?? null);
  const letter = (me?.name || me?.email || '').trim().charAt(0).toUpperCase();
  return (
    <>
      <span className="ava-face">{url && !error ? <img src={url} alt="" draggable={false} /> : letter || <Icon name="user" size={22} weight={1.9} label={t('guest')} />}</span>
      <svg className="ava-ring" viewBox="0 0 52 52" aria-hidden="true" {...barwa('guest')}>
        <circle cx="26" cy="26" r="23.5" />
        {share > 0 && <circle className="ava-ring-on" cx="26" cy="26" r="23.5" pathLength="100" strokeDasharray="100 100" strokeDashoffset={100 - Math.max(3, share * 100)} />}
      </svg>
    </>
  );
}

/** The list is on its way before the finger is up. */
const warmPanel = (): void => void Promise.all([preloadSheet('me'), preloadCard('points')]).catch(() => {});

interface Props {
  world: World;
  session: Session | undefined;
  frameRef: (element: HTMLElement | null) => void;
  /** The scanner fills the glass, or nothing has been set up yet (`useNoAvatar`). */
  away: boolean;
}

/** `gone`: its own sheet has grown out of it, a sheet asks who the person is, or something fills the whole glass. `alone`: no face stands beside it. */
export const Find = memo(function Find({ gone, alone }: { gone: boolean; alone: boolean }) {
  const t = useT(copy);
  const left = useRef(false);
  if (gone) left.current = true;
  return (
    <button type="button" className="find" aria-label={t('search')} inert={gone} data-gone={gone || undefined} data-alone={alone || undefined} data-back={(!gone && left.current) || undefined} onClick={() => { feel('dotyk'); sheets.open('search'); }}>
      <Icon name="search" size={22} weight={2.4} />
    </button>
  );
});

/** In the town it is the face. In the firm and in the panel of TAPI the same place is the way back to the town, and a magnifier for the things of that world: the menu below always belongs to the world one is in. */
export const Corner = memo(function Corner({ world, session, frameRef, away }: Props) {
  const t = useT(copy);
  const points = usePoints(session);
  const unread = session?.unread ?? 0;
  if (world !== 'guest') {
    return (
      <div ref={frameRef} className="corner" hidden={away}>
        <button type="button" className="find" aria-label={t('search')} onClick={() => { feel('dotyk'); sheets.open('here'); }}><Icon name="search" size={22} weight={2.4} /></button>
        <button type="button" className="to-city" data-press="" aria-label={t('city')} onClick={(event) => { feel('dotyk'); void worlds.enter('guest', { origin: { x: event.clientX, y: event.clientY } }); }}><Icon name="city" size={22} weight={2} /><b>{t('cityShort')}</b></button>
      </div>
    );
  }
  return (
    <div ref={frameRef} className="corner" hidden={away}>
      <button type="button" className="ava" aria-haspopup="dialog" aria-label={unread ? `${t('open')}. ${t('unread')}` : t('open')} onPointerDown={warmPanel} onClick={() => { feel('dotyk'); openPanel('points'); }}>
        <Face session={session} share={points ? levelShare(points.level) : 0} />
        {unread > 0 && <i className="ava-dot" {...barwa(37)} />}
      </button>
    </div>
  );
});
