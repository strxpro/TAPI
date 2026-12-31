/** A story of the venue as a picture for Instagram: 1080 × 1920, drawn in the phone, sent through its own sheet. */
import type { Photo, VenueRef } from '../../api/contract';
import { PIN, windowPath } from '../../kit/okno/shape';
import { hueFor, tones } from '../../theme';
import { HEAD, drawWindow, lay, pictureOf, sheet, write } from './pen';

export const STORY = { width: 1080, height: 1920 } as const;
/** Instagram lays its own buttons over the top and the bottom of a story. */
const SAFE = { top: 250, bottom: 1580 } as const;
const EDGE = 96;

export interface StoryArt {
  venue: Pick<VenueRef, 'id' | 'name' | 'kind' | 'hue'>;
  /** The words of the story. Empty = the name of the venue is the big thing. */
  text: string;
  photo: Photo | null;
}
/** `shareImage(await storyImage(…), 'relacja')`. Throws when the photo cannot be read: say so, do not send a picture without it. */
export async function storyImage({ venue, text, photo }: StoryArt): Promise<Blob> {
  const paint = tones(hueFor(venue));
  const { canvas, pen } = await sheet(STORY.width, STORY.height, paint.glow);
  const width = STORY.width - 2 * EDGE;
  const words = text.trim();
  const main = words || venue.name;

  if (photo) {
    const box = { w: 860, h: 1_010, x: (STORY.width - 860) / 2, y: SAFE.top };
    await drawWindow(pen, box, photo);
    const y = write(pen, main, { x: EDGE, y: box.y + box.h + 24, width, size: 132, lines: 3, height: 236, font: HEAD, weight: 850, color: paint.ink, align: 'center' });
    if (words) write(pen, venue.name, { x: EDGE, y: y + 10, width, size: 44, weight: 700, color: paint.deep, align: 'center' });
  } else {
    // No photo: the words themselves are in the window.
    const box = { w: 980, h: 1_270, x: (STORY.width - 980) / 2, y: SAFE.top + 30 };
    pen.fillStyle = paint.full;
    pen.fill(new Path2D(windowPath(box, 0)));
    const letters = { width: box.w - 170, size: 190, lines: 6, height: 700, font: HEAD, weight: 850 } as const;
    const { height } = lay(pen, main, letters);
    // The middle of the window, not of its point.
    const top = box.y + (box.h * 0.88 - height - (words ? 70 : 0)) / 2;
    const y = write(pen, main, { ...letters, x: box.x + 85, y: top, color: paint.onfull, align: 'center' });
    if (words) write(pen, venue.name, { x: box.x + 170, y: y + 22, width: box.w - 340, size: 46, weight: 700, color: paint.onfull, align: 'center' });
  }

  // The sign of the app, small and below everything: the picture is about the venue.
  const mark = { w: 34, h: 34 * PIN, x: STORY.width / 2 - 78, y: 1_712 };
  pen.fillStyle = paint.ink;
  pen.fill(new Path2D(windowPath(mark, 0)));
  write(pen, 'TAPI', { x: mark.x + 48, y: mark.y - 9, width: 200, size: 48, font: HEAD, weight: 850, color: paint.ink });
  return pictureOf(canvas);
}
