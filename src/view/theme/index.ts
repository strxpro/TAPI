/**
 * Importing this file puts the letters, the colours and the base styles into the document.
 *
 *   setWorld('biz')        colours of a world for the whole document
 *   setLook('dark')        light or dark
 *   setAccent('kobalt')    the guest's own colour
 *
 * They only write `data-world`, `data-theme` and `data-accent` on <html>. Any element may carry the same attributes
 * to show another world inside itself, and `barwa(venue)` (tokens.ts) dresses it in the colour of a place.
 */
import type { World } from '../shell/routes';
import { groundOf, paletteCss, type Accent, type Look } from './tokens';
import './fonts';
import './theme.css';

export * from './tokens';
export { fontReady } from './fonts';

const root = document.documentElement;

const style = document.createElement('style');
style.dataset.palette = '';
style.textContent = paletteCss();
document.head.prepend(style);

const listeners = new Set<() => void>();
/** Hears every change of world or look. */
export function onTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function put(key: 'world' | 'theme' | 'accent', value: string): void {
  if (root.dataset[key] === value) return;
  root.dataset[key] = value;
  listeners.forEach((listener) => listener());
}

export const world = (): World => (root.dataset.world as World | undefined) ?? 'guest';
export const look = (): Look => (root.dataset.theme === 'dark' ? 'dark' : 'light');
export const setWorld = (next: World): void => put('world', next);
export const setLook = (next: Look): void => put('theme', next);
export const setAccent = (next: Accent): void => put('accent', next);
/** The colour behind everything, for the status bar of the phone. */
export const groundNow = (): string => groundOf(world(), look())[0];

root.dataset.world ??= 'guest';
root.dataset.accent ??= 'las';
root.dataset.theme ??= matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
