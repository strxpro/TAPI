/**
 * What stands where a dish has no photograph: the thing it is, cut out of coloured paper, on a field in the colour of
 * the venue. A drawing and nothing else: nobody takes it for a picture of the plate that will come.
 */
import type { ReactElement, ReactNode } from 'react';
import { barwa } from '../../theme';
import { pinPath, windowPath } from '../../kit/okno/shape';
import { DRAWN } from './menu-drawings';
import { hashOf } from './menu-find';

const TOKEN = /([^();]+)\(|\)|([abswk])([\d.]*)(?:_([^_]+)_)?(?:~([\d.]+))?(!?)([@Mm][^;]*);/gi;

/** How it is written: `menu-drawings.ts`. */
function draw(written: string): ReactNode[] {
  const open: { key: number; way: string; inside: ReactNode[] }[] = [{ key: 0, way: '', inside: [] }];
  for (const { 0: all, 1: way, 2: letter, 3: width, 4: dash, 5: opacity, 6: hole, 7: shape, index: key } of written.matchAll(TOKEN)) {
    if (way) open.push({ key, way, inside: [] });
    else if (all === ')') {
      const { key: at, way: how, inside } = open.pop()!;
      const hue = Number(how);
      open.at(-1)!.inside.push(<g key={at} {...(hue ? barwa(hue) : { transform: how.replace(/([tr])([^tr]+)/g, (_, sort: string, by: string) => `${sort === 't' ? 'translate' : 'rotate'}(${by.trim()})`) })}>{inside}</g>);
    } else {
      const line = letter! < 'a';
      const look = {
        className: line ? `l${letter!.toLowerCase()}` : letter!, ...(width && { strokeWidth: width }), ...(dash && { strokeDasharray: dash }),
        ...(opacity && { opacity }), ...(hole && { fillRule: 'evenodd' as const }),
      };
      const [x, y, rx, ry = rx] = shape!.slice(1).split(' ');
      open.at(-1)!.inside.push(shape!.startsWith('@') ? <ellipse key={key} {...look} cx={x} cy={y} rx={rx} ry={ry} /> : <path key={key} {...look} d={shape} />);
    }
  }
  return open[0]!.inside;
}
const drawn = new Map<ThingName, ReactElement>();
function thing(name: ThingName): ReactElement {
  let made = drawn.get(name);
  if (!made) drawn.set(name, (made = <>{PIZZAS.has(name) ? draw(DRAWN.dough) : null}{draw(DRAWN[name])}</>));
  return made;
}

export type ThingName = keyof typeof DRAWN;
/** They all lie on the same dough. */
const PIZZAS = new Set<ThingName>(['pizza', 'marinara', 'funghi']);

/** Fields a thing may stand on. */
const FIELDS = [
  pinPath(104, 112, 8, 4),
  'M60 5a55 55 0 1 1 0 110A55 55 0 0 1 60 5z',
  windowPath({ x: 8, y: 8, w: 104, h: 104 }, 1, 40),
  'M8 112V58a52 52 0 0 1 104 0v54a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z',
  'M8 8h52a52 52 0 0 1 52 52v52H60A52 52 0 0 1 8 60z',
] as const;

/** The bare thing, without a field. */
export function Thing({ name, className }: { name: ThingName; className?: string }) {
  return <svg className={`m-art ${className ?? ''}`} viewBox="0 0 100 100" aria-hidden="true">{thing(name)}</svg>;
}

/** The thing with a white edge, as if stuck there, on a field whose shape and turn belong to this dish. */
export function Still({ name, of, className }: { name: ThingName; of: string; className?: string }) {
  const hash = hashOf(of);
  const turn = ((hash >>> 4) % 19) - 9;
  const field = hash % FIELDS.length;
  // A pin and an arch stand; the others may lean.
  const lean = field === 0 || field === 3 ? 0 : (((hash >>> 9) % 4) * 90);
  return (
    <svg className={`m-art m-still ${className ?? ''}`} viewBox="0 0 120 120" aria-hidden="true">
      <path className="m-field" d={FIELDS[field]} transform={lean ? `rotate(${lean} 60 60)` : undefined} />
      <g className="m-thing"><g transform={`translate(16.500 ${field === 0 ? 12 : 16.5}) scale(.87) rotate(${turn} 50 50)`}><g className="m-edge">{thing(name)}</g>{thing(name)}</g></g>
    </svg>
  );
}
