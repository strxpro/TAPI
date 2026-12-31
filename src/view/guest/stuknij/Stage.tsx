/** The ground of everything that happens at a stand: one colour from edge to edge, one pin, one big word. */
import type { ReactNode } from 'react';
import { PinShape, Screen } from '../../kit';
import { clamp } from '../../motion';
import { barwa, hueFor, type Barwa } from '../../theme';
import './stuknij.css';

/** The colour of the tab, the same the menu gives its door (shell/light.tsx). */
export const SCAN_HUE = 78;

/** The pin and the big word take what the phone has: on a short one, or with large letters, there is still room for the answer under them. */
export function sizes(): { pin: number; big: number } {
  const letters = (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
  const spare = window.innerHeight - 524 * Math.max(1, letters);
  const least = letters > 1.1 ? 0.76 : 1;
  return { pin: Math.round(clamp(spare * 0.5, 76 * least, 196)), big: Math.round(clamp(spare * 0.375, 66 * least, 150)) };
}

interface Props {
  hue: Barwa;
  /** The colour from a moment ago: the new one runs out of the pin over it. */
  was?: Barwa;
  /** At the top left: whose stand it is. */
  head?: ReactNode;
  onClose?(): void;
  children: ReactNode;
  /** The white part at the bottom, with the point of the pin cut into its edge. */
  sheet?: ReactNode;
  /** `false`: it is still under the edge of the phone. */
  up?: boolean;
  className?: string;
}
export function Stage({ hue, was, head, onClose, children, sheet, up = true, className }: Props) {
  return (
    <div className={`sk ${className ?? ''}`} {...barwa(hue)}>
      {was === undefined || hueFor(was) === hueFor(hue) ? null : <i className="sk-was" aria-hidden="true" {...barwa(was)} />}
      <i key={hueFor(hue)} className="sk-ground" aria-hidden="true" data-runs={was !== undefined || undefined} />
      <Screen ground="full" left={head ?? ' '} nav={false} {...(onClose && { onClose })}>
        <div className="sk-mid">{children}</div>
        {sheet ? <div className="sk-sheet" data-up={up || undefined}>{sheet}</div> : null}
      </Screen>
    </div>
  );
}

/** The black pin of the stand with something in it. */
export const Black = ({ size, children }: { size: number; children?: ReactNode }) => (
  <span className="sk-black" style={{ width: size }}>
    <PinShape size={size} />
    <span className="sk-black-in">{children}</span>
  </span>
);
