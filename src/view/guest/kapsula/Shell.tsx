/**
 * The capsule: our pin cut across into two halves that fit into each other. `part` says how far apart they are: 0 is closed,
 * 1 is wide open. A spring is followed without rendering. Whatever is given as children stands between the halves.
 */
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { PIN, pinPath } from '../../kit';
import { onDraw, type Spring } from '../../motion';

const W = 100;
const H = W * PIN;
/** The seam: soft teeth, so that both halves click. */
const TEETH = 'Q93 57 86 52T72 52T58 52T44 52T30 52T16 52T0 52';
const TOP = `M-4 -4H104V52H100${TEETH}H-4Z`;
const LOW = `M-4 ${H + 4}H104V52H100${TEETH}H-4Z`;

export function Shell({ size, part, children, className = '', style }: { size: number; part: Spring | number; children?: ReactNode; className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '');
  const top = useRef<SVGSVGElement>(null);
  const low = useRef<SVGSVGElement>(null);
  const hole = useRef<SVGEllipseElement>(null);
  useEffect(() => {
    const draw = () => {
      const p = typeof part === 'number' ? part : part.p;
      if (top.current) top.current.style.transform = `translateY(${(-p * 40).toFixed(2)}%) rotate(${(-p * 15).toFixed(2)}deg)`;
      if (low.current) low.current.style.transform = `translateY(${(p * 24).toFixed(2)}%) rotate(${(p * 5).toFixed(2)}deg)`;
      // Inside it is dark: the opening shows as the lid goes up.
      hole.current?.setAttribute('ry', (Math.max(0, Math.min(1, p * 1.4)) * 13).toFixed(2));
    };
    draw();
    return typeof part === 'number' ? undefined : onDraw(draw);
  }, [part]);
  const pin = pinPath(W);
  return (
    <div className={`ka-shell ${className}`} style={{ width: size, height: size * PIN, ...style }}>
      <svg ref={low} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><defs><clipPath id={`${id}l`}><path d={LOW} /></clipPath><clipPath id={`${id}p`}><path d={pin} /></clipPath></defs><ellipse ref={hole} className="ka-hole" cx="50" cy="54" rx="49" ry="0" /><g clipPath={`url(#${id}l)`}><path className="ka-lower" d={pin} /><g clipPath={`url(#${id}p)`}><path className="ka-shade" d="M0 46H20Q24 80 60 108L0 108Z" /></g><path className="ka-seam" d={`M100 52${TEETH}`} /></g></svg>
      <div className="ka-between">{children}</div>
      <svg ref={top} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><defs><clipPath id={`${id}t`}><path d={TOP} /></clipPath></defs><g clipPath={`url(#${id}t)`}><path className="ka-upper" d={pin} /><path className="ka-light" d="M17 41C18 26 27 16 40 13" /><path className="ka-seam" d={`M100 52${TEETH}`} /></g></svg>
    </div>
  );
}
