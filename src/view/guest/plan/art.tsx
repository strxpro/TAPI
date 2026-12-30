/** The drawings of the planner: the route on the first page, the coins, the route while the plan is made. */
import type { CSSProperties } from 'react';
import { Icon } from '../../kit';

const pop = (at: number, x: number, y: number) => ({ '--at': `${at}s`, transformOrigin: `${x}px ${y}px` }) as CSSProperties;

/** From the start through a place and a tick to a finished plan. Drawn once, from the left. */
export const Route = ({ start, end }: { start: string; end: string }) => (
  <svg className="pl-route" viewBox="6 20 210 92" aria-hidden="true">
    <path className="pl-ground" d="M14 96h194" />
    <mask id="pl-mask"><path className="pl-reveal" pathLength={1} d="M26 78C58 78 52 40 84 40s26 34 58 34 30-40 54-40" /></mask>
    <path className="pl-dashes" mask="url(#pl-mask)" d="M26 78C58 78 52 40 84 40s26 34 58 34 30-40 54-40" />
    <circle className="pl-ring" cx="26" cy="78" r="14" />
    <circle className="pl-dot pl-pop" cx="26" cy="78" r="7.5" style={pop(0.2, 26, 78)} />
    <text x="14" y="109">{start}</text>
    <g className="pl-pop" style={pop(0.6, 84, 40)}><path className="pl-paper" d="M84 53s9-7.6 9-13.4a9 9 0 10-18 0C75 45.4 84 53 84 53z" /><circle className="pl-mint" cx="84" cy="39.4" r="3.2" /></g>
    <g className="pl-pop" style={pop(0.95, 142, 74)}><rect className="pl-paper" x="130" y="62" width="24" height="24" rx="7" /><path className="pl-tick" d="M136 74l4.4 4.4 8-8" /></g>
    <g className="pl-pop" style={pop(1.3, 196, 34)}><circle className="pl-dot" cx="196" cy="34" r="13" /><path className="pl-white" d="M190 34l4.6 4.6L203 30" /></g>
    <text x="208" y="109" textAnchor="end">{end}</text>
  </svg>
);

export const Coins = ({ lit }: { lit: number }) => (
  <div className="pl-coins" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} data-on={i < lit || undefined} style={{ '--i': i } as CSSProperties} />)}</div>
);

export const Busy = ({ title, rows }: { title: string; rows: readonly string[] }) => (
  <div className="pl-busy" role="status">
    <svg viewBox="0 0 240 180" aria-hidden="true">
      <path className="pl-line" pathLength={1} d="M28 148C48 120 42 92 74 84c34-8 30 34 62 24 30-9 18-52 45-58" />
      <circle className="pl-dot pl-pop" cx="28" cy="148" r="7" style={pop(0.05, 28, 148)} />
      <circle className="pl-paper pl-pop" cx="74" cy="84" r="6" style={pop(0.45, 74, 84)} />
      <circle className="pl-paper pl-pop" cx="136" cy="108" r="6" style={pop(0.8, 136, 108)} />
      <circle className="pl-wave" cx="181" cy="50" r="18" />
      <g className="pl-pop" style={pop(1.15, 181, 61)}><path className="pl-dot" d="M188 50c0 4.8-7 11-7 11s-7-6.2-7-11a7 7 0 1114 0z" /><circle className="pl-hole" cx="181" cy="50" r="2.6" /></g>
    </svg>
    <h1>{title}</h1>
    <ul>{rows.map((row, i) => <li key={row} style={{ '--at': `${0.15 + i * 0.4}s` } as CSSProperties}><i><Icon name="check" size={12} weight={3.2} /></i>{row}</li>)}</ul>
  </div>
);
