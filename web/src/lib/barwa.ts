import type { CSSProperties } from 'react';
import { hueFor, tones, type Barwa } from '@tapi/theme/tokens';

const known = new Map<number, CSSProperties>();

/**
 * Dresses an element and everything in it in the colour of a place, a kind of place or a hue, by day and by night:
 * `<section {...barwa(venue)}>`. The same numbers as in the app (src/view/theme). `--l` and `--d` are the switch of the
 * look, see palette.css; the short names of the site (`--paper`, `--field` …) follow in base.css.
 */
export function barwa(what: Barwa): { 'data-hue': string; style: CSSProperties } {
  const hue = hueFor(what);
  let style = known.get(hue);
  if (!style) {
    const [day, night] = [tones(hue, 'light'), tones(hue, 'dark')];
    const both = (['mist', 'pale', 'glow', 'full', 'deep'] as const).map((name) => [`--${name}`, day[name] === night[name] ? day[name] : `var(--l,${day[name]})var(--d,${night[name]})`]);
    style = Object.fromEntries(both) as CSSProperties;
    known.set(hue, style);
  }
  return { 'data-hue': '', style };
}
