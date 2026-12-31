import type { ReactNode } from 'react';
import { PIN, pinPath } from './okno/shape';

/** Where the code should be: the outline of a pin. The camera picture lies under it. */
export function ScanFrame({ children, still }: { children?: ReactNode; /** Found: the pin fills with the colour of the place. */ still?: boolean }) {
  const box = `0 0 22 ${22 * PIN}`;
  return (
    <div className="k-scan" data-still={still || undefined}>
      <svg className="k-scan-fill" viewBox={box} aria-hidden="true"><path d={pinPath(22)} /></svg>
      <svg viewBox={box} aria-hidden="true"><path d={pinPath(22)} /></svg>
      {children}
    </div>
  );
}
