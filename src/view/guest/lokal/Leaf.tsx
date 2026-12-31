import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { hueFor, paint, type Barwa } from '../../theme';

/** The inside of a sheet that belongs to a venue: the paper around it takes the colour of the place too, so in the dark it is one sheet and not two. */
export function Leaf({ hue: what, className, children }: { hue: Barwa; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const hue = hueFor(what);
  useLayoutEffect(() => {
    const sheet = box.current?.closest<HTMLElement>('.sheet');
    if (sheet) paint(sheet, hue);
  }, [hue]);
  return <div ref={box} className={className ? `l-sheet ${className}` : 'l-sheet'}>{children}</div>;
}
