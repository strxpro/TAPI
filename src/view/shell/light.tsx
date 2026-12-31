/**
 * The light a screen stands in. A screen about one place, or one that goes from place to place, says whose light it is,
 * and the ground behind it changes over without a jump:
 *
 *   useLight(entryKey, venue)      // a venue, a kind of venue, a world or a bare hue 0–360
 */
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { barwa, hueFor, WORLD_HUE, type Barwa } from '../theme';
import { worldOf, type Tab } from './routes';

/** The tabs of the guest are rooms of different colours, side by side in the menu: sky, sun, violet, raspberry. The other two worlds have one each. */
const TAB_HUE: Readonly<Partial<Record<Tab, number>>> = { 'guest.map': 232, 'guest.tap': 78, 'guest.crew': 293 };
const foretold = new Map<Tab, Barwa>();
export const hueOfTab = (tab: Tab): Barwa => foretold.get(tab) ?? TAB_HUE[tab] ?? worldOf(tab);
/** A tab that is going to stand in the light of one place says so before it is opened: its door and its first frame are right at once. */
export function foretell(tab: Tab, of: Barwa | null): void {
  if (of === null) foretold.delete(tab);
  else foretold.set(tab, hueFor(of));
}

const lights = new Map<string, Barwa>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useLight(entryKey: string, of: Barwa | null | undefined): void {
  const hue = of === null || of === undefined ? null : typeof of === 'string' && of in WORLD_HUE ? of : hueFor(of);
  useLayoutEffect(() => {
    if (hue === null) return;
    lights.set(entryKey, hue as Barwa);
    tell();
    return () => {
      lights.delete(entryKey);
      tell();
    };
  }, [entryKey, hue]);
}

/** The same for what moves without React. */
export const lightNow = (entryKey: string): Barwa | null => lights.get(entryKey) ?? null;
/** The light of a screen, for what stands around it: the door of the menu. `null` when the screen has not said. */
export const useLightOf = (entryKey: string | null): Barwa | null => useSyncExternalStore(subscribe, () => (entryKey === null ? null : (lights.get(entryKey) ?? null)));

/** Behind the screen: the old light stays under the new one until that has come up. Two sheets, only their opacity moves. */
export function Light({ entryKey }: { entryKey: string }) {
  const now = useSyncExternalStore(subscribe, () => lights.get(entryKey) ?? null);
  const [under, setUnder] = useState<Barwa | null>(null);
  const last = useRef(now);
  if (now === null) return null;
  const settle = () => {
    last.current = now;
    setUnder(now);
  };
  return (
    <div className="light" aria-hidden="true">
      {under !== null && <i {...barwa(under)} />}
      <i key={hueFor(now)} data-comes={under === null ? undefined : ''} {...barwa(now)} onAnimationEnd={settle} />
    </div>
  );
}
/** The same as `{...barwa(what)}` for an element made by hand. */
export function wear(el: HTMLElement, what: Barwa): void {
  delete el.dataset.world;
  delete el.dataset.hue;
  for (const [name, value] of Object.entries(barwa(what))) el.setAttribute(name, String(value));
}
