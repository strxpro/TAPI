/** How the other side of the card shares its room: as many lines as the sentence needs, and all that is left for the hours. No DOM here. */
import { tie } from '../../kit/okno/fit';

export interface Letter {
  /** Height of the part one writes on, px. */
  write: number;
  /** Letters of the sentence and the way from one line to the next. */
  font: number;
  row: number;
  /** One place of the day. From `BIG` on its thing stands there and the hour goes under the name. */
  hour: number;
}
/** The letters of a field may not be smaller: the phone would zoom in on it. */
const FONTS = [27, 25, 23, 21, 19, 17.5, 16] as const;
const LEADING = 1.5;
const HOUR = { least: 40, most: 184 } as const;
/** The button under a list that does not end on the card. */
export const MORE = 44;
export const BIG = 66;

/** How many lines the text takes in a field so wide. */
export function linesOf(text: string, width: number, measure: (text: string) => number): number {
  let [lines, last] = [1, ''];
  for (const word of tie(text.trim()).split(' ')) {
    const longer = last ? `${last} ${word}` : word;
    if (measure(longer) <= width) last = longer;
    else {
      // A word longer than the line goes on in the next one.
      const own = Math.max(1, Math.ceil(measure(word) / width));
      lines += last ? own : own - 1;
      last = word;
    }
  }
  return lines;
}

/** `room`: height inside of the edges; `mark`: down to where the postmark goes; `width`: of the field. */
export function letterOf({ room, mark, width, stops, text, measure }: { room: number; mark: number; width: number; stops: number; text: string; measure(text: string): number }): Letter {
  // The longest sentence in the smallest letters always has its lines, and the postmark its place.
  const least = Math.max(mark, 7 * FONTS.at(-1)! * LEADING);
  const hours = room - least;
  const whole = hours / stops >= HOUR.least;
  // More of them than there is room for: as many whole rows as go over the button.
  const hour = whole ? Math.min(HOUR.most, hours / stops) : (hours - MORE) / Math.max(1, Math.floor((hours - MORE) / HOUR.least));
  const write = whole ? room - hour * stops : least;
  const font = FONTS.find((size) => linesOf(text, width / size, measure) * size * LEADING <= write) ?? FONTS.at(-1)!;
  return { write, font, row: write / Math.floor(write / (font * LEADING)), hour };
}
