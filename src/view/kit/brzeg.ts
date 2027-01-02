/**
 * How a sheet of colour is cut at the top, as one path for `clip-path`. A mask would say the same, but a mask is a second picture
 * that the phone lays over the first again and again; a path is cut once, when the strip is drawn.
 */
export type Edge = 'wave' | 'ticket' | 'arc' | 'torn' | 'steps' | 'tilt';

/** The strip is 26 px high, its bottom is the sheet. */
const WHOLE = { arc: 'ellipse(74% 100% at 50% 100%)', tilt: 'polygon(0 0, 100% 100%, 0 100%)' } as const;
/** Where the line starts, one piece of it, how wide the piece is. */
const LINES = {
  wave: [13, 'c22 0 22-12 45-12s41 24 63 24 14-12 22-12', 130],
  torn: [11, 'l9 5 7-6 11 3 6-5 13 8 8-4 10 7 9-9 12 4 7-6 14 9 9-3 8-7 11 6 10-3 9 8 12-9 8 5 11-7 9 9 10-5 9 3 8-6 10 3', 230],
  steps: [25, 'v-12h24v-12h24v12h24v12h24', 96],
  ticket: [0, 'h6a12 12 0 0 0 24 0h6', 36],
} as const;
/** The widest screen the app is opened on. */
const WIDEST = 1400;

const known = new Map<Edge, string>();
export function cutOf(edge: Edge): string {
  if (edge === 'arc' || edge === 'tilt') return WHOLE[edge];
  const [start, piece, width] = LINES[edge];
  const made = known.get(edge) ?? `path("M0 ${start}${piece.repeat(Math.ceil(WIDEST / width))}V26H0Z")`;
  known.set(edge, made);
  return made;
}
