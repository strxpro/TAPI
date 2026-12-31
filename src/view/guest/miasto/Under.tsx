/**
 * The town under the frames. Every place has its own drawn piece of the map with the place exactly under the tip; between two of
 * them the pieces slide with the finger. Close neighbours lie on the same streets, so nobody sees that there are two.
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Town, VenueCard } from '../../api/contract';
import { feel, ZnakLokalu } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { cityOf } from '../../map/cities';
import { GUEST_DARK, GUEST_LIGHT } from '../../map/colors';
import { drawMini, projectMini, type Mini } from '../../map/mini';
import { miniNow, miniOf } from '../../map/minis';
import { clamp, onDraw, smooth, type Spring } from '../../motion';
import { router } from '../../shell/app';
import { look, onTheme } from '../../theme';
import { words } from './words';

/** Drawn around what is seen, px on every side. */
const MORE = 150;
/** Two places further apart than this do not run past the whole town: a short way, and one piece comes over the other. */
const WAY = 180;
/** The sign of a neighbour, and how much room it needs. */
const SIGN = 34;
const ROOMY = 44;

const useLook = () => {
  const [now, set] = useState(look);
  useEffect(() => onTheme(() => set(look())), []);
  return now;
};
function useMini(town: string): Mini | null {
  const [mini, setMini] = useState<Mini | null>(() => miniNow(town)?.mini ?? null);
  useEffect(() => {
    let here = true;
    setMini(miniNow(town)?.mini ?? null);
    void miniOf(town).then((known) => here && setMini(known?.mini ?? null));
    return () => {
      here = false;
    };
  }, [town]);
  return mini;
}

export interface UnderProps {
  town: Town;
  venues: readonly VenueCard[];
  /** Which place is in the middle, between two while it moves. */
  at: Spring;
  y: number;
  width: number;
  height: number;
  /** Where the tip of the frame points, px from the top of the map. */
  tip: number;
  active: boolean;
  onPin(id: string): void;
}

export const Under = memo(function Under({ town, venues, at, y, width, height, tip, onPin }: UnderProps) {
  const t = useT(words);
  const f = useFormat();
  const mini = useMini(town.id);
  const theme = useLook();
  const zoom = useMemo(() => Math.max(cityOf(town).zoom + 0.9, 15), [town]);
  const pieces = useRef(new Map<number, HTMLElement>());
  const [near, setNear] = useState(() => Math.round(at.p));
  const view = useMemo(() => {
    const size = { width: width + 2 * MORE, height: height + 2 * MORE };
    return { ...size, padding: { bottom: size.height - 2 * (MORE + tip) } };
  }, [width, height, tip]);

  const draw = useRef(() => {});
  draw.current = () => {
    const low = clamp(Math.floor(at.p), 0, venues.length - 1);
    const part = clamp(at.p - low, 0, 1);
    const a = venues[low];
    const b = venues[low + 1];
    let way = { x: 0, y: 0 };
    if (a && b) {
      const to = projectMini({ ...view, center: a, zoom }, b);
      const [dx, dy] = [to.x - (MORE + width / 2), to.y - (MORE + tip)];
      const k = Math.min(1, WAY / (Math.hypot(dx, dy) || 1));
      way = { x: dx * k, y: dy * k };
    }
    pieces.current.forEach((el, i) => {
      const shown = i === low || (i === low + 1 && part > 0.02);
      el.style.visibility = shown ? 'visible' : 'hidden';
      if (!shown) return;
      const k = i === low ? -part : 1 - part;
      el.style.transform = `translate(${(way.x * k).toFixed(1)}px,${(way.y * k).toFixed(1)}px)`;
      el.style.opacity = i === low ? '1' : smooth(part, 0.1, 0.7).toFixed(3);
      el.style.zIndex = i === low ? '0' : '1';
    });
    const now = Math.round(at.p);
    setNear((was) => (was === now ? was : now));
  };
  useLayoutEffect(() => draw.current());
  useEffect(() => onDraw(() => draw.current()), []);

  const open = () => {
    feel('rosnie');
    router.select('guest.map');
  };
  const name = f.pick(town.name);
  return (
    <div className="od-map" style={{ top: y, height }} role="group" aria-label={t('map', { town: name })}>
      {venues.map((one, i) => (Math.abs(i - near) > 1 ? null : (
        <div key={one.id} ref={(el) => void (el ? pieces.current.set(i, el) : pieces.current.delete(i))} className="od-piece" style={{ left: -MORE, top: -MORE, width: view.width, height: view.height }}>
          <Piece mini={mini} venue={one} venues={venues} view={view} zoom={zoom} dark={theme === 'dark'} here={i === near} onPin={onPin} />
        </div>
      )))}
      <button type="button" className="od-unfold" aria-label={t('mapOpen')} onClick={open} />
      <p className="od-credit-map" aria-hidden="true">© OpenStreetMap</p>
    </div>
  );
});

interface View { width: number; height: number; padding: { bottom: number } }
/** One place in the middle of its streets, drawn once, and the signs of the ones around it. */
const Piece = memo(function Piece({ mini, venue, venues, view, zoom, dark, here, onPin }: { mini: Mini | null; venue: VenueCard; venues: readonly VenueCard[]; view: View; zoom: number; dark: boolean; here: boolean; onPin(id: string): void }) {
  const t = useT(words);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { lat, lng } = venue;
  useLayoutEffect(() => {
    if (!mini || !canvas.current) return;
    drawMini(canvas.current, mini, { ...view, center: { lat, lng }, zoom, colors: dark ? GUEST_DARK : GUEST_LIGHT, font: getComputedStyle(document.body).fontFamily });
    canvas.current.dataset.drawn = '';
  }, [mini, view, lat, lng, zoom, dark]);
  const signs = useMemo(() => {
    const taken: { x: number; y: number }[] = [];
    return venues.flatMap((one) => {
      if (one.id === venue.id) return [];
      const spot = projectMini({ ...view, center: { lat, lng }, zoom }, one);
      if (spot.x < ROOMY || spot.y < ROOMY || spot.x > view.width - ROOMY || spot.y > view.height - ROOMY) return [];
      if (taken.some((other) => Math.hypot(other.x - spot.x, other.y - spot.y) < ROOMY)) return [];
      taken.push(spot);
      return [{ one, ...spot }];
    });
  }, [venues, venue.id, view, lat, lng, zoom]);
  return (
    <>
      <canvas ref={canvas} aria-hidden="true" />
      {signs.map(({ one, x, y }) => (
        <button key={one.id} type="button" className="od-sign" tabIndex={here ? 0 : -1} style={{ left: x, top: y }} aria-label={t('pinOf', { name: one.name })} onClick={() => { feel('dotyk'); onPin(one.id); }}>
          <ZnakLokalu venue={one} size={SIGN} rim />
        </button>
      ))}
      <i className="od-spot" style={{ left: view.width / 2, top: (view.height - view.padding.bottom) / 2 }} />
    </>
  );
});
