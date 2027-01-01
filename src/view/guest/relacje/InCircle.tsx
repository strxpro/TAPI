/** What a story is in its circle: the photo it opens with, its words when all of them fit, or its colour and a sign. Never half a sentence. */
import type { Photo as PhotoData } from '../../api/contract';
import { Icon, Photo } from '../../kit';
import { barwa, type Barwa } from '../../theme';
import './in-circle.css';
import { linesIn } from './lines';

/** The smallest letters we use, and how wide one is, px. */
const LETTER = 7.3;
/** How much of the width is there for a line that is not in the middle. */
const ACROSS = 0.78;

export function InCircle({ photo, text, hue, size }: { photo: PhotoData | null; text: string; hue: Barwa; size: number }) {
  if (photo) return <Photo photo={photo} radius={0} />;
  const lines = linesIn(text, Math.floor((size * ACROSS) / LETTER));
  return <span className="re-words" {...barwa(hue)}>{lines ? lines.map((line, i) => <b key={i}>{line}</b>) : <Icon name="chat" size={Math.round(size * 0.44)} weight={2.3} />}</span>;
}
