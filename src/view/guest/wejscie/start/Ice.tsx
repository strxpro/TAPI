/** The real map of Kraków under ice. Where the pin goes, plates break off and the city gets its colours. */
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { feel, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, onDraw, onTick, Spring, SPRINGS } from '../../../motion';
import { GUEST_DARK, GUEST_LIGHT } from '../../../map/colors';
import { KRAKOW } from '../../../map/cities';
import { iceScale, plateAt, PLATE_M } from '../../../map/ice';
import { drawMini } from '../../../map/mini';
import { miniOf } from '../../../map/minis';
import { look } from '../../../theme';
import { stage, type SceneProps } from './held';

/** The Main Square, so there is something to uncover: green Planty, squares, houses. */
const MIDDLE = { lat: 50.0612, lng: 19.9372 };
const ZOOM = 15.35;
/** Broken plates that count as "I got it". */
const ENOUGH = 9;
const NOISE_MS = 95;

interface Plate { x: number; y: number; rim: number[] }
interface Shard { points: number[]; x: number; y: number; vx: number; vy: number; turn: number; spin: number; age: number; light: boolean }
const THINGS_AT = [
  { cut: THINGS.lody, x: 0.24, y: 0.3, size: 92 },
  { cut: THINGS.mariacki, x: 0.72, y: 0.24, size: 128 },
  { cut: THINGS.rower, x: 0.52, y: 0.74, size: 116 },
] as const;

export function Ice({ room, pin, cup, on, onDone, ref }: SceneProps) {
  const at = useMemo(() => stage(room), [room]);
  const town = useRef<HTMLCanvasElement>(null);
  const ice = useRef<HTMLCanvasElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const colors = look() === 'dark' ? GUEST_DARK : GUEST_LIGHT;
  const [found, setFound] = useState<readonly number[]>([]);
  const live = useRef({ plates: [] as Plate[], shards: [] as Shard[], broken: 0, done: false, heard: 0, stop: null as (() => void) | null, moved: 0, way: null as (() => void) | null }).current;
  const reach = at.low ? 46 : 54;

  useEffect(() => {
    let here = true;
    const [below, above] = [town.current, ice.current];
    if (!below || !above) return;
    const view = { center: MIDDLE, zoom: ZOOM, width: room.w, height: room.h };
    const scale = iceScale(MIDDLE, ZOOM);
    const size = PLATE_M * scale;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    live.plates = [];
    live.broken = 0;
    const [x0, y0] = [room.w / 2, room.h / 2];
    // Plates under the words stay: something has to be read there.
    const free = at.words.top + at.words.height + size * 0.35;
    for (let i = Math.floor(-x0 / size) - 1; i <= Math.ceil(x0 / size) + 1; i++) {
      for (let j = Math.floor(-y0 / size) - 1; j <= Math.ceil(y0 / size) + 1; j++) {
        const { x, y, rim } = plateAt(i, j);
        const [px, py] = [x0 + (i * PLATE_M + x) * scale, y0 + (j * PLATE_M + y) * scale];
        if (py < free) continue;
        live.plates.push({ x: px, y: py, rim: Array.from(rim, (v, k) => (k % 2 ? y0 + (j * PLATE_M + v) * scale : x0 + (i * PLATE_M + v) * scale)) });
      }
    }
    for (const canvas of [below, above]) {
      canvas.width = Math.round(room.w * ratio);
      canvas.height = Math.round(room.h * ratio);
    }
    void miniOf(KRAKOW.id).then((known) => {
      if (!here) return;
      const pen = above.getContext('2d');
      if (!known || !pen) {
        // The pack did not come: a field of the same ice, and green ground under it.
        for (const [canvas, color] of [[below, colors.park], [above, colors.fog]] as const) {
          const plain = canvas.getContext('2d');
          if (plain) { plain.fillStyle = color; plain.fillRect(0, 0, canvas.width, canvas.height); }
        }
        return;
      }
      drawMini(below, known.mini, { ...view, colors, ratio });
      const frozen = document.createElement('canvas');
      drawMini(frozen, known.mini, { ...view, colors, ratio, ice: { anchor: MIDDLE, opacity: 0.94, open: new Set(), trail: [] } });
      pen.drawImage(frozen, 0, 0);
    });
    return () => {
      here = false;
      live.stop?.();
      live.way?.();
    };
  }, [room, colors]);

  const fall = () => {
    if (live.stop) return;
    const canvas = air.current;
    const pen = canvas?.getContext('2d');
    if (!canvas || !pen) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(room.w * ratio);
    canvas.height = Math.round(room.h * ratio);
    live.stop = onTick((dt) => {
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, room.w, room.h);
      live.shards = live.shards.filter((one) => one.age < 0.95 && one.y < room.h + 80);
      for (const one of live.shards) {
        one.age += dt;
        one.vy += 1500 * dt;
        one.x += one.vx * dt;
        one.y += one.vy * dt;
        one.turn += one.spin * dt;
        pen.save();
        pen.translate(one.x, one.y);
        pen.rotate(one.turn);
        const part = Math.max(0.05, 1 - one.age * 0.9);
        pen.scale(part, part);
        pen.globalAlpha = Math.min(1, (0.95 - one.age) * 4);
        pen.beginPath();
        one.points.forEach((v, k) => { if (k % 2) pen[k === 1 ? 'moveTo' : 'lineTo'](one.points[k - 1]!, v); });
        pen.closePath();
        pen.fillStyle = one.light ? colors.crack : colors.fog;
        pen.fill();
        pen.lineWidth = 2;
        pen.strokeStyle = one.light ? colors.fog : colors.crack;
        pen.stroke();
        pen.restore();
      }
      if (live.shards.length) return true;
      live.stop = null;
      pen.clearRect(0, 0, room.w, room.h);
      return false;
    });
  };
  const smash = (x: number, y: number, radius = reach) => {
    const pen = ice.current?.getContext('2d');
    if (!pen) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const hit = live.plates.filter((plate) => Math.hypot(plate.x - x, plate.y - y) < radius);
    if (!hit.length) return;
    live.plates = live.plates.filter((plate) => !hit.includes(plate));
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const plate of hit) {
      const outline = () => {
        pen.beginPath();
        plate.rim.forEach((v, k) => { if (k % 2) pen[k === 1 ? 'moveTo' : 'lineTo'](plate.rim[k - 1]!, v); });
        pen.closePath();
      };
      // The neighbours show the side they broke along; then the plate is gone.
      pen.globalCompositeOperation = 'source-atop';
      outline();
      pen.lineWidth = 7;
      pen.lineJoin = 'round';
      pen.strokeStyle = colors.iceSide;
      pen.stroke();
      pen.globalCompositeOperation = 'destination-out';
      outline();
      pen.fill();
      pen.globalCompositeOperation = 'source-over';
      if (calm()) continue;
      const corners = plate.rim.length / 2;
      for (let k = 0; k < corners; k += 2) {
        const tri = [plate.x, plate.y];
        for (let n = 0; n <= 2; n++) tri.push(plate.rim[((k + n) % corners) * 2]!, plate.rim[((k + n) % corners) * 2 + 1]!);
        const [cx, cy] = [(tri[2]! + tri[4]! + plate.x) / 3, (tri[3]! + tri[5]! + plate.y) / 3];
        const [ox, oy] = [cx - x, cy - y];
        const far = Math.hypot(ox, oy) || 1;
        live.shards.push({ points: tri.map((v, i) => v - (i % 2 ? cy : cx)), x: cx, y: cy, vx: (ox / far) * 190 + (Math.random() - 0.5) * 120, vy: (oy / far) * 120 - 260 - Math.random() * 160, turn: 0, spin: (Math.random() - 0.5) * 9, age: 0, light: k % 4 === 0 });
      }
    }
    fall();
    const now = performance.now();
    if (now - live.heard > NOISE_MS) {
      live.heard = now;
      feel('lod');
    }
    live.broken += hit.length;
    const seen = THINGS_AT.flatMap((thing, i) => (Math.hypot(thing.x * room.w - x, at.top + thing.y * at.height - y) < radius + 34 ? [i] : []));
    if (seen.length) setFound((old) => (seen.some((i) => !old.includes(i)) ? [...new Set([...old, ...seen])] : old));
    if (live.broken >= ENOUGH && !live.done) {
      live.done = true;
      onDone();
    }
  };
  useImperativeHandle(ref, () => ({
    hold(x, y) {
      live.way?.();
      const [fx, fy] = [pin.x.p, pin.y.p];
      pin.follow(x, y);
      // A quick finger leaves no gaps.
      const steps = Math.min(8, Math.ceil(Math.hypot(x - fx, y - fy) / reach));
      for (let i = 1; i <= Math.max(1, steps); i++) smash(fx + ((x - fx) * i) / Math.max(1, steps), fy + ((y - fy) * i) / Math.max(1, steps));
    },
    free() {
      pin.turn.to(0);
    },
    leave() {
      live.way?.();
      live.way = null;
      pin.turn.to(0);
    },
    show() {
      live.way?.();
      let gone = 0;
      const from = { x: pin.x.p, y: pin.y.p };
      const spot = (t: number) => ({ x: from.x + Math.sin(t * Math.PI * 2) * room.w * 0.3, y: from.y - (1 - Math.cos(t * Math.PI * 2)) * at.height * 0.24 });
      if (calm()) {
        for (let i = 0; i <= 10; i++) smash(spot(i / 10).x, spot(i / 10).y);
        return;
      }
      live.way = onTick((dt) => {
        gone += dt / 1.5;
        const { x, y } = spot(Math.min(1, gone));
        pin.follow(x, y);
        smash(x, y);
        if (gone < 1) return true;
        live.way = null;
        pin.turn.to(0);
        return false;
      });
    },
  }), [room, at, colors]);

  /** The coffee falls on the ice and breaks it, then the plate under the pin gives way: one sees what will happen. */
  const landed = useRef(false);
  useEffect(() => {
    if (!on || landed.current) return;
    const timers = [
      setTimeout(() => {
        landed.current = true;
        smash(cup.x.t, cup.y.t, reach * 1.15);
      }, 60),
      setTimeout(() => { if (!pin.held && live.broken < 4) smash(pin.x.p, pin.y.p + pin.s.p * 0.5, reach * 0.95); }, 420),
    ];
    return () => timers.forEach(clearTimeout);
  }, [on]);
  return (
    <div className="ws-stage">
      <canvas ref={town} className="ws-map" />
      <div className="ws-found">{THINGS_AT.map((thing, i) => <Popped key={i} on={found.includes(i)} x={thing.x * room.w} y={at.top + thing.y * at.height}><Wycinek cut={thing.cut} size={at.low ? thing.size * 0.78 : thing.size} edge /></Popped>)}</div>
      <canvas ref={ice} className="ws-map" />
      <canvas ref={air} className="ws-map" />
    </div>
  );
}

function Popped({ on, x, y, children }: { on: boolean; x: number; y: number; children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const size = useRef(new Spring(0, SPRINGS.gum)).current;
  useEffect(() => {
    const draw = () => { if (el.current) el.current.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${Math.max(0.001, size.p).toFixed(3)}) rotate(${((1 - size.p) * -30).toFixed(1)}deg)`; };
    draw();
    return onDraw(draw);
  }, [x, y]);
  useEffect(() => {
    if (!on) return;
    size.to(1);
    feel('klocek');
  }, [on]);
  return <div ref={el} className="ws-popped">{children}</div>;
}
