/** The rows and cards that places and events are shown with everywhere: city, saved, search, a team's plan. */
import { useRef, type CSSProperties, type ReactNode } from 'react';
import type { Photo as PhotoData } from '../api/contract';
import { feel } from '../feel/feel';
import { toneFor } from '../theme/tokens';
import { IconButton } from './Button';
import { NoPhoto } from './Drawing';
import type { IconName } from './icons';
import { pinPath } from './okno/shape';
import { Photo } from './Photo';
import { pressOf, type Press } from './press';
import type { OfPlace } from './znak/znak';
import { ZnakLokalu } from './znak/ZnakLokalu';

/** A photograph stands in a pin. */
const PIN_CUT = { clipPath: `path('${pinPath(68)}')` };

interface Save {
  /** `undefined` = no bookmark on this row. */
  saved?: boolean;
  onSave?(): void;
  /** "Zapisz Gałgan" / "Usuń Gałgan z zapisanych" */
  saveLabel?: string;
}

export interface VenueRowProps extends Save {
  id: string;
  name: string;
  photo: PhotoData | null;
  /** The place itself, for its logo on the photograph; a place without one gets its first letter. */
  sign?: OfPlace;
  /** The ring of its stories, around the photograph (`Halo`). */
  halo?: ReactNode;
  /** Stands on the quiet field when there is no photograph. */
  icon: IconName;
  /** "4,9" and "(431)"; without opinions leave it out. */
  rating?: { average: string; count: string } | null;
  /** "Kawiarnia" */
  kind: string;
  price?: 1 | 2 | 3 | null;
  /** "Otwarte do 21:00" and whether it is open now. */
  open?: { text: string; now: boolean } | null;
  /** "Kazimierz · 400 m" */
  place?: string | null;
  /** The word for an ad. A paid place always says it. */
  ad?: string | null;
  /** A small pill under the lines: "Rezerwacja", a dish that was looked for. */
  note?: ReactNode;
  label: string;
  onPress(press: Press): void;
  morph?: string;
  /** Turn in a list: it comes in a moment after the one before. */
  turn?: number;
}

/** A place in a list. The photograph and the name are what the next screen takes over. */
export function VenueRow({ id, name, photo, sign, halo, icon, rating, kind, price, open, place, ad, note, label, onPress, morph, turn, saved, onSave, saveLabel }: VenueRowProps) {
  const card = useRef<HTMLDivElement>(null);
  return (
    <div className="k-row-wrap k-rise" style={{ '--turn': Math.min(turn ?? 0, 8) } as CSSProperties}>
      <div ref={card} className="k-venue" {...(morph && { 'data-morph': morph })}>
        <button type="button" className="k-cover" data-press="" aria-label={label} onClick={(event) => {
          if (!card.current) return;
          feel('dotyk');
          onPress(pressOf(event, card.current, morph));
        }} />
        <span className="k-venue-pic">
          {halo}
          <span className="k-venue-photo" data-tone={toneFor(id)} style={PIN_CUT}>{photo ? <Photo photo={photo} /> : <NoPhoto icon={icon} />}</span>
          {sign ? <ZnakLokalu venue={sign} size={30} rim /> : null}
        </span>
        <span className="k-venue-main">
          <span className="k-venue-name k-word"><span>{name}</span></span>
          <span className="k-venue-line">
            {rating ? <span className="k-venue-rating">{rating.average} <svg width="13" height="13.6" viewBox="0 0 13 13.6" fill="currentColor" aria-hidden="true"><path d={pinPath(13)} /></svg><span>({rating.count})</span></span> : null}
            <span>{kind}{'\u00a0'}{price ? <span className="k-price" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} data-on={n <= price || undefined} />)}</span> : null}</span>
          </span>
          <span className="k-venue-line">
            {open ? <span className="k-open" data-now={open.now || undefined}>{open.text}</span> : null}
            {place ? <span>{place}</span> : null}
          </span>
          {ad || note ? <span className="k-venue-notes">{ad ? <span className="k-tag">{ad}</span> : null}{note}</span> : null}
        </span>
      </div>
      {onSave ? <span className="k-venue-save"><IconButton icon="bookmark" look="bare" size={44} label={saveLabel ?? ''} on={saved ?? false} onPress={onSave} /></span> : null}
    </div>
  );
}

export interface EventCardProps {
  title: string;
  photo: PhotoData | null;
  icon?: IconName;
  id: string;
  /** "Dziś" / "Trwa": on the picture at the top left. */
  tag?: string;
  /** Happens right now: the tag has a small pin. */
  live?: boolean;
  /** "18:00": on the picture at the bottom right. */
  time?: string;
  /** Where, and how much. */
  place?: string;
  label: string;
  onPress(press: Press): void;
  morph?: string;
  turn?: number;
}

/** What happens today: a card 224 px wide for a line that scrolls (`Rail`). */
export function EventCard({ title, photo, icon = 'calendar', id, tag, live, time, place, label, onPress, morph, turn }: EventCardProps) {
  return (
    <button type="button" className="k-event k-rise" data-press="" data-tone={toneFor(id)} {...(morph && { 'data-morph': morph })} aria-label={label} style={{ '--turn': Math.min(turn ?? 0, 8) } as CSSProperties} onClick={(event) => {
        feel('dotyk');
        onPress(pressOf(event, event.currentTarget, morph));
      }}>
      <span className="k-event-photo" data-tone={toneFor(id)}>
        {photo ? <Photo photo={photo} /> : <NoPhoto icon={icon} />}
        {tag ? <b className="k-event-tag">{live ? <i className="k-live" /> : null}{tag}</b> : null}
        {time ? <b className="k-event-time">{time}</b> : null}
      </span>
      <span className="k-event-main">
        <span className="k-event-title k-word"><span>{title}</span></span>
        {place ? <span className="k-event-place">{place}</span> : null}
      </span>
    </button>
  );
}

/** A line of cards that scrolls sideways and stops at each of them. */
export const Rail = ({ children, label }: { children: ReactNode; label: string }) => <div className="k-rail" role="group" aria-label={label}>{children}</div>;

export interface EventRowProps extends Save {
  title: string;
  /** The date tile: "STY", "5", "wt". */
  date: { month: string; day: string; weekday: string };
  /** "Muzyka" */
  tag: string;
  time: string;
  place: string;
  price?: string | null;
  label: string;
  onPress(press: Press): void;
  morph?: string;
  turn?: number;
  quiet?: boolean;
}

/** An event with its date on an accent tile. */
export function EventRow({ title, date, tag, time, place, price, label, onPress, morph, turn, saved, onSave, saveLabel, quiet }: EventRowProps) {
  const card = useRef<HTMLDivElement>(null);
  return (
    <div className="k-row-wrap k-rise" style={{ '--turn': Math.min(turn ?? 0, 8) } as CSSProperties}>
      <div ref={card} className="k-venue k-eventrow" data-quiet={quiet || undefined} {...(morph && { 'data-morph': morph })}>
        <button type="button" className="k-cover" data-press="" aria-label={label} onClick={(event) => {
          if (!card.current) return;
          feel('dotyk');
          onPress(pressOf(event, card.current, morph));
        }} />
        <span className="k-date" aria-hidden="true"><small>{date.month}</small><b>{date.day}</b><small>{date.weekday}</small></span>
        <span className="k-venue-main">
          <span className="k-venue-line"><span className="k-tag">{tag}</span><span>{time}</span></span>
          <span className="k-event-title k-word"><span>{title}</span></span>
          <span className="k-venue-line"><span>{place}</span>{price ? <b className="k-acc">{price}</b> : null}</span>
        </span>
      </div>
      {onSave ? <span className="k-venue-save"><IconButton icon="bookmark" look="bare" size={44} label={saveLabel ?? ''} on={saved ?? false} onPress={onSave} /></span> : null}
    </div>
  );
}
