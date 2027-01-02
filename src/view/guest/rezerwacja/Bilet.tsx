/** The ticket of a table, in the colour of the venue: who and where on one side, the hour on the stub, holes of a punch between them. */
import type { ReactNode } from 'react';
import './bilet.css';

export interface BiletProps {
  children: ReactNode;
  stub: ReactNode;
  /** `bar`: the wide button at the bottom of a venue · `big`: the sheet where it is filled in. */
  size?: 'bar' | 'big';
  /** Without holes: a button that is no ticket. */
  plain?: boolean;
  /** The booking is made: the stub comes off. */
  torn?: boolean;
}
export function Bilet({ children, stub, size = 'bar', plain = false, torn = false }: BiletProps) {
  return (
    <span className="bilet" data-size={size} data-plain={plain || undefined} data-torn={torn || undefined}>
      <span className="bilet-main">{children}</span>
      <span className="bilet-stub">{stub}</span>
    </span>
  );
}

/** How long the stub falls, ms: the same as in bilet.css. */
export const TEAR_MS = 720;
