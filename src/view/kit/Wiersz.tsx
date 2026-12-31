import type { ReactNode } from 'react';
import type { VenueKind } from '../api/contract';
import { feel } from '../feel/feel';
import { barwa, type Barwa } from '../theme/tokens';
import { Icon } from './icons';
import type { Picture } from './okno/picture';
import { pressOf, type Press } from './press';
import { Rzecz } from './Rzecz';

export interface WierszProps {
  /** The name. */
  children: ReactNode;
  sub?: ReactNode;
  /** What lies at the left. `null` for a row without a thing. */
  picture?: Picture;
  kind?: VenueKind;
  hue?: Barwa;
  /** Something else at the left: a face, a date. */
  start?: ReactNode;
  /** A number at the right: "200", "19:30". */
  end?: ReactNode;
  /** A code that is already yours, on a small ink plate instead of `end`. */
  code?: string | null;
  /** Not within reach yet: the thing and the number are pale. */
  dim?: boolean;
  onPress?(press: Press): void;
  arrow?: boolean;
  morph?: string;
  label?: string;
}

/** A row with a thing, straight on the ground. Several lie in a `<Stack gap={0}>`. */
export function Wiersz({ children, sub, picture, kind, hue, start, end, code, dim, onPress, arrow, morph, label }: WierszProps) {
  const inside = (
    <>
      {start !== undefined ? <span className="wiersz-start">{start}</span> : kind || picture ? <span className="wiersz-start"><Rzecz field picture={picture ?? null} {...(kind && { kind })} size={58} /></span> : null}
      <span className="wiersz-main"><b>{children}</b>{sub ? <small>{sub}</small> : null}</span>
      {code ? <span className="wiersz-code">{code}</span> : end !== undefined && end !== null ? <span className="wiersz-end">{end}</span> : null}
      {arrow ? <Icon name="next" size={19} weight={2.3} /> : null}
    </>
  );
  const props = { className: 'wiersz', 'data-dim': dim || undefined, ...(hue !== undefined && barwa(hue)), ...(morph && { 'data-morph': morph }) };
  if (!onPress) return <div {...props} aria-label={label}>{inside}</div>;
  return (
    <button
      type="button"
      {...props}
      data-press=""
      aria-label={label}
      onClick={(event) => {
        feel('dotyk');
        onPress(pressOf(event, event.currentTarget, morph));
      }}
    >
      {inside}
    </button>
  );
}
