/**
 * A lighter mode, by itself. In the first seconds of scrolling the gaps between frames are measured; a phone that cannot keep up gets
 * `<html data-lzej>`, and then decorations in motion stand still. Colours, photographs, sheets and morphs stay as they are. The same
 * is behind „Mniej ruchu” in the settings, and what a person has chosen there is never changed by a measurement.
 */
import { useSyncExternalStore } from 'react';
import { storage } from '../feel/bridge';
import { judge } from './judge';

const KEY = 'tapi.lzej';
/** So much scrolling is enough to know, ms. */
const LOOKS = 3_500;
/** The finger has stopped, ms. */
const PAUSE = 140;
/** What was measured is measured again after so many days: systems and apps change. */
const DAYS = 14;

/** `on`, `off`: a person's choice. `self <day>`: measured. */
const kept = storage.get(KEY);
const today = (): number => Math.floor(Date.now() / 86_400_000);
const chosen = kept === 'on' || kept === 'off';
const measured = Number(kept?.startsWith('self ') ? kept.slice(5) : NaN);
let now = kept === 'on' || today() - measured < DAYS;
const heard = new Set<() => void>();

function show(next: boolean): void {
  now = next;
  document.documentElement.toggleAttribute('data-lzej', next);
  for (const tell of heard) tell();
}
/** Do decorations stand still? */
export const lighter = (): boolean => now;
/** The switch „Mniej ruchu”. */
export function setLighter(on: boolean): void {
  void storage.set(KEY, on ? 'on' : 'off');
  decided = true;
  show(on);
}
const listen = (tell: () => void): (() => void) => (heard.add(tell), () => void heard.delete(tell));
export const useLighter = (): boolean => useSyncExternalStore(listen, lighter);

let decided = chosen || now;

/** Starts once, when the app stands. Listens only until it knows, and draws no frame unless a finger is scrolling. */
export function watchLightness(): void {
  document.documentElement.toggleAttribute('data-lzej', now);
  if (decided || typeof requestAnimationFrame !== 'function') return;
  const gaps: number[] = [];
  let sum = 0;
  let last = 0;
  let touched = 0;
  let running = false;
  const look = (at: number): void => {
    if (last) {
      gaps.push(at - last);
      sum += at - last;
    }
    last = at;
    if (performance.now() - touched < PAUSE && sum < LOOKS && !decided) return void requestAnimationFrame(look);
    running = false;
    last = 0;
    if (sum < LOOKS && !decided) return;
    removeEventListener('scroll', scrolled, true);
    if (decided) return;
    decided = true;
    const said = judge(gaps);
    if (said === 'late') void storage.set(KEY, `self ${today()}`);
    if (said !== 'keeps') show(true);
  };
  const scrolled = (): void => {
    touched = performance.now();
    if (running) return;
    running = true;
    requestAnimationFrame(look);
  };
  addEventListener('scroll', scrolled, { capture: true, passive: true });
}
