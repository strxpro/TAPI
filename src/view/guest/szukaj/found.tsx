/** One thing that was found and is neither a place nor an event, in any of the three worlds. Light on purpose: the panels use it without the town. */
import type { CSSProperties, ReactNode } from 'react';
import { highlight } from '../../api';
import { feel, Icon, pressOf, type Press } from '../../kit';
import { barwa } from '../../theme';
import './szukaj.css';

export interface Other { key: string; hue: number; name: string; sub: string; picture: ReactNode; /** Its own shape, not a drawing on a coloured field. */ bare?: boolean; /** Changes what is behind the search, so the search does not come back over it. */ stays?: boolean; open(press: Press): void }

/** The letters that were typed, underlined. */
export function Marked({ children, q }: { children: string; q: string }) {
  if (q.length < 2) return children;
  return highlight(children, q).map(({ text, hit }, i): ReactNode => (hit ? <mark key={i}>{text}</mark> : text));
}

export function OtherFound({ one, q, turn, onOpen }: { one: Other; q: string; turn: number; onOpen(press: Press): void }) {
  return (
    <div className="q-row k-rise" style={{ '--turn': Math.min(turn, 8) } as CSSProperties} {...barwa(one.hue)}>
      <button type="button" className="q-in" data-press="" data-other={one.key} onClick={(event) => { feel('rosnie'); onOpen(pressOf(event, event.currentTarget)); }}>
        <span className="q-pic" data-bare={one.bare || undefined}><i>{one.picture}</i></span>
        <span className="q-text"><b><Marked q={q}>{one.name}</Marked></b><span>{one.sub}</span></span>
        <Icon name="next" size={20} weight={2.4} />
      </button>
    </div>
  );
}
