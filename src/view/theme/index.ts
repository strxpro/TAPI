/**
 * Importing this file puts the font, the palette and the base styles into the document.
 *
 *   setWorld('biz')        colours of a world for the whole document
 *   setLook('dark')        light or dark
 *
 * Both only write `data-world` and `data-theme` on <html>. Any element may carry the same two attributes
 * to show another world inside itself (the flood between worlds does).
 */
import type { World } from '../shell/routes';
import { groundOf, paletteCss, type Look } from './tokens';
import './theme.css';

export * from './tokens';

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
function put(key: 'world' | 'theme', value: string): void {
  if (root.dataset[key] === value) return;
  root.dataset[key] = value;
  listeners.forEach((listener) => listener());
}

export const world = (): World => (root.dataset.world as World | undefined) ?? 'guest';
export const look = (): Look => (root.dataset.theme === 'dark' ? 'dark' : 'light');
export const setWorld = (next: World): void => put('world', next);
export const setLook = (next: Look): void => put('theme', next);
/** The colour behind everything, for the status bar of the phone. */
export const groundNow = (): string => groundOf(world(), look())[0];

root.dataset.world ??= 'guest';
root.dataset.theme ??= matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
