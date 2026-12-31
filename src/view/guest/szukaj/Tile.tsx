/** A coloured field with a thing in it. Switched on it fills with ink from below, and the thing leans out with a tick beside it. */
import { barwa } from '../../theme';
import { feel, Icon, pressOf, Wycinek, type Press } from '../../kit';
import type { Shown } from './things';

export interface TileProps extends Shown {
  name: string;
  note?: string | undefined;
  /** `undefined`: it leads somewhere instead of being on or off. */
  on?: boolean;
  busy?: boolean;
  size?: number;
  onPress(press: Press): void;
}
export function Tile({ hue, cut, name, note, on, busy, size = 70, onPress }: TileProps) {
  return (
    <button
      type="button" className="q-tile" data-press="" data-door={on === undefined || undefined} aria-pressed={on} aria-busy={busy || undefined} {...barwa(hue)}
      onClick={(event) => {
        if (busy) return;
        feel(on === undefined ? 'dotyk' : on ? 'cofnij' : 'zatrzask');
        onPress(pressOf(event, event.currentTarget));
      }}
    >
      <i aria-hidden="true" />
      <b>{name}</b>
      {note ? <small>{note}</small> : null}
      <span aria-hidden="true"><Wycinek cut={cut} size={size} /></span>
      {on === undefined ? null : <em aria-hidden="true"><Icon name="check" size={16} weight={3.4} /></em>}
    </button>
  );
}
