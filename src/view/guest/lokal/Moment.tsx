import type { CSSProperties } from 'react';
import type { Photo as PhotoData } from '../../api/contract';
import { feel, Icon, Photo, toneFor, type Press } from '../../kit';
import { pressOf } from '../../kit/press';

export interface MomentProps {
  id: string;
  photo: PhotoData | null;
  title: string;
  /** "2 godz. temu", "Sobota, 10:00" */
  tag: string;
  /** A story: a line at the top, full until it has been watched. */
  story?: boolean;
  seen?: boolean;
  turn: number;
  morph: string;
  onPress(press: Press): void;
}

/** One thing that happens here: a tall picture with its time, the words under it. */
export function Moment({ id, photo, title, tag, story = false, seen = false, turn, morph, onPress }: MomentProps) {
  return (
    <button
      type="button" className="v-moment k-rise" data-press="" data-morph={morph} aria-label={`${title}, ${tag}`} style={{ '--turn': Math.min(turn, 8) } as CSSProperties}
      onPointerDown={() => feel('ugiecie')} onClick={(event) => onPress(pressOf(event, event.currentTarget, morph))}
    >
      <span className="v-moment-photo" data-tone={toneFor(id)}>
        {photo ? <Photo photo={photo} /> : <Icon name={story ? 'image' : 'calendar'} size={30} weight={1.5} />}
        {story ? <i data-seen={seen || undefined} /> : null}
        <b>{tag}</b>
      </span>
      <span className="v-moment-title">{title}</span>
    </button>
  );
}
