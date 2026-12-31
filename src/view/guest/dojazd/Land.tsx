/** The little town in the sheet: the ball sets out, runs along the streets and leaves a ribbon behind it, all the way to the door. */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Id, LatLng, VenuePin } from '../../api/contract';
import { feel, Icon, Person, PIN, PinShape, Rzecz } from '../../kit';
import { GUEST_DARK, GUEST_LIGHT } from '../../map';
import { tilesOf, toLatLng } from '../../map/geo';
import { drawMini, projectMini, type MiniView } from '../../map/mini';
import { spotAt } from '../../map/streets';
import { calm, clamp, onDraw, Spring } from '../../motion';
import { look, tones } from '../../theme';
import { coloursOf } from './ground';
import type { Found } from './trail';
import { Kulka } from './things';

/** It rushes off and brakes at the door. */
const RUN = { k: 26, c: 9.4 } as const;
const WIDE = 9;

export function Land({ found, from, to, hue, place, straight, pin, start, goal }: { found: Found; from: LatLng; to: LatLng; hue: number; /** The colour of the place: the town is painted in it. */ place: number; /** Only the direction: nobody here knows the way of a car. */ straight: boolean; /** How wide the pin is, px. */ pin: number; start: ReactNode; goal: ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const ball = useRef<HTMLSpanElement>(null);
  const [begin, end] = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)];
  const run = useRef(new Spring(0, RUN));
  const { known, way } = found;

  useLayoutEffect(() => {
    const [box, below, above] = [room.current, ground.current, over.current];
    if (!box || !below || !above) return;
    const width = box.clientWidth;
    const height = box.clientHeight;
    const line = way && !straight ? [from, ...way.line.map((spot) => known!.streets.back(spot)), to] : [from, to];
    const view = around(line, width, height, pin);
    const points = line.map((at) => projectMini(view, at));
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y));
    const whole = lengths[lengths.length - 1]!;
    const own = { line: points, at: lengths, metres: whole };
    if (known) drawMini(below, known.mini, { ...view, colors: painted(place) });
    const put = (el: HTMLElement | null, { x, y }: { x: number; y: number }) => el && (el.style.transform = `translate(${x}px,${y}px)`);
    put(begin.current, points[0]!);
    put(end.current, points[points.length - 1]!);

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    above.width = width * ratio;
    above.height = height * ratio;
    const pen = above.getContext('2d')!;
    pen.lineCap = pen.lineJoin = 'round';
    const paint = tones(hue, 'light');
    const draw = () => {
      const done = Math.min(1, Math.max(0, run.current.p)) * whole;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, width, height);
      const tip = spotAt(own, done);
      const trace = (wide: number, colour: string) => {
        pen.beginPath();
        pen.moveTo(points[0]!.x, points[0]!.y);
        for (let i = 1; i < points.length && lengths[i]! < done; i++) pen.lineTo(points[i]!.x, points[i]!.y);
        pen.lineTo(tip.x, tip.y);
        pen.lineWidth = wide;
        pen.strokeStyle = colour;
        pen.stroke();
      };
      pen.setLineDash(straight || !way ? [2, 15] : []);
      if (!straight && way) trace(WIDE + 6, paint.ink);
      trace(straight || !way ? WIDE - 1 : WIDE, straight || !way ? paint.ink : paint.full);
      // At the door the ball jumps into the pin.
      const into = clamp((run.current.p - 0.9) / 0.1, 0, 1);
      if (ball.current) ball.current.style.transform = `translate(${tip.x}px,${tip.y - into * 40}px) scale(${1 - into})`;
      const near = end.current?.firstElementChild as HTMLElement | null;
      if (near) near.style.transform = `scale(${0.82 + 0.18 * into + 0.2 * Math.sin(into * Math.PI)})`;
    };
    if (calm()) run.current.set(1);
    else {
      run.current.set(0);
      run.current.to(1);
    }
    draw();
    let told = calm();
    const stop = onDraw(() => {
      if (!told && run.current.p > 0.985) told = true, feel('laduje');
      draw();
    });
    return () => (stop(), run.current.stop());
  // The places, not the objects that carry them.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [known, way, straight, hue, place, pin, from.lat, from.lng, to.lat, to.lng]);
  useEffect(() => () => run.current.stop(), []);

  return (
    <div ref={room} className="dj-land" aria-hidden="true" data-wait={found.state === 'opening' || undefined}>
      <canvas ref={ground} className="dj-ground" data-in={known ? '' : undefined} />
      <canvas ref={over} className="dj-over" />
      <span ref={begin} className="dj-start">{start}</span>
      <span ref={end} className="dj-goal"><i>{goal}</i></span>
      <span ref={ball} className="dj-runner"><Kulka size={30} /></span>
    </div>
  );
}

/** The little town in the colours of the guide: one paper for the land, white streets. */
function painted(hue: number) {
  const { land, street, edge } = coloursOf(hue, look());
  return { ...(look() === 'dark' ? GUEST_DARK : GUEST_LIGHT), land, roadMain: street, roadStreet: street, roadPath: street, roadEdge: edge };
}

/** The pin with the face of the place in it. */
export const Goal = ({ size, children }: { size: number; children: ReactNode }) => (
  <span className="dj-pin" style={{ width: size, height: size * PIN }}><PinShape size={size} /><b>{children}</b></span>
);

/** Whose door it is: the photograph of the place, or the face of a friend. */
export function Face({ pin, person, size }: { pin: VenuePin | undefined; person: { id: Id; name: string } | null; size: number }) {
  if (person) return <Person id={person.id} name={person.name} size={size} silent />;
  return pin ? <Rzecz picture={pin.cover ?? undefined} kind={pin.kind} hue={pin} size={size} /> : <Icon name="flag" size={size / 2} weight={2.4} />;
}

/** Room at the sides, over and under the way, and for the pin, px. */
const [SIDE, EDGE, AROUND] = [34, 24, 12];
/** All of it in the frame. */
function around(points: readonly LatLng[], width: number, height: number, pin: number): MiniView {
  const base = { center: points[0]!, zoom: 14, width, height };
  const flat = points.map((at) => projectMini(base, at));
  const [x0, x1] = [Math.min(...flat.map(({ x }) => x)), Math.max(...flat.map(({ x }) => x))];
  const [y0, y1] = [Math.min(...flat.map(({ y }) => y)), Math.max(...flat.map(({ y }) => y))];
  // The pin stands over the last point and never grows with the town: the closest view in which everything fits.
  const last = flat[flat.length - 1]!;
  const [wide, tall] = [pin + AROUND, pin * PIN + AROUND * 1.5];
  const fit = (zoom: number) => {
    const grow = 2 ** (zoom - 14);
    const box = { left: Math.min(x0 * grow - SIDE, last.x * grow - wide / 2), right: Math.max(x1 * grow + SIDE, last.x * grow + wide / 2), top: Math.min(y0 * grow - EDGE, last.y * grow - tall), bottom: y1 * grow + EDGE };
    return { grow, box, fits: box.right - box.left <= width && box.bottom - box.top <= height };
  };
  let zoom = 17;
  while (zoom > 10 && !fit(zoom).fits) zoom -= 0.05;
  const { grow, box } = fit(zoom);
  const shift = { x: (box.left + box.right) / 2 - (width / 2) * grow, y: (box.top + box.bottom) / 2 - (height / 2) * grow };
  const { x, y } = tilesOf(points[0]!);
  const tile = 512 * grow;
  return { width, height, zoom, center: toLatLng({ x: x + shift.x / tile, y: y + shift.y / tile }) };
}
