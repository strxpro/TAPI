import type { ReactNode } from 'react';

/** The dark frame of the scanner: four mint corners and a line of light. The camera picture lies under it. */
export function ScanFrame({ children, still }: { children?: ReactNode; /** Found, or no camera: the line rests. */ still?: boolean }) {
  return (
    <div className="k-scan" data-still={still || undefined}>
      <i /><i /><i /><i />
      <span className="k-scan-line" aria-hidden="true" />
      {children}
    </div>
  );
}
