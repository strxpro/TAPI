/** Four doors, four colours of rubber: the one under the finger takes room from the others and then the whole screen. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { feel, Nazwa, Wycinek, zoom } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, onDraw, Spring, SPRINGS } from '../../../motion';
import { useT } from '../../../i18n/core';
import { watchSize } from '../../../kit/okno/watch';
import { barwa } from '../../../theme';
import { play } from './copy';

export type Door = 'first' | 'have' | 'biz' | 'look';
export const DOOR_HUE: Record<Door, number> = { first: 355, have: 232, biz: 92, look: 150 };
const DOORS = [
  { door: 'first', share: 1.32, cut: THINGS.lody, size: 1.18, x: 0.8, turn: 9 },
  { door: 'have', share: 1, cut: THINGS.kawa, size: 1.24, x: 0.76, turn: -5 },
  { door: 'biz', share: 1, cut: THINGS.latarnia, size: 1.34, x: 0.82, turn: 6 },
  { door: 'look', share: 0.92, cut: THINGS.rower, size: 1.06, x: 0.73, turn: -4 },
] as const satisfies readonly { door: Door; [more: string]: unknown }[];
const GIVE = 30;

export function Doors({ open, onPick }: { open: Door | null; onPick(door: Door): void }) {
  const t = useT(play);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [held, setHeld] = useState<number | null>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const tops = useRef(DOORS.map(() => new Spring(1400, SPRINGS.gum))).current;
  useEffect(() => (box.current ? watchSize(box.current, setRoom) : undefined), []);

  const safe = room.h ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0 : 0;
  const rest = useMemo(() => {
    const all = DOORS.reduce((sum, { share }) => sum + share, 0);
    let y = 0;
    return DOORS.map(({ share }, i) => {
      const height = ((room.h - safe) * share) / all + (i ? 0 : safe);
      const at = { y, height };
      y += height;
      return at;
    });
  }, [room, safe]);

  const came = useRef(false);
  useEffect(() => {
    if (!room.h) return;
    const picked = open ? DOORS.findIndex(({ door }) => door === open) : -1;
    tops.forEach((top, i) => {
      if (picked >= 0) return void top.tune({ k: 130, c: 21 }).to(i <= picked ? 0 : room.h + 60);
      const give = held === null ? 0 : i <= held ? -GIVE * (i === 0 ? 0 : 0.7) : GIVE;
      const to = rest[i]!.y + give;
      if (came.current || calm()) return void top.tune(SPRINGS.gum).to(to);
      top.set(i ? room.h + 80 * i : 0);
      setTimeout(() => top.tune(SPRINGS.gum).to(to), 60 + i * 55);
    });
    came.current = true;
  }, [room, rest, held, open]);
  useEffect(() => {
    const draw = () => rows.current.forEach((row, i) => { if (row) row.style.transform = `translateY(${tops[i]!.p.toFixed(1)}px)`; });
    draw();
    return onDraw(draw);
  }, []);
  useEffect(() => {
    if (held === null) return;
    const off = () => setHeld(null);
    window.addEventListener('pointerup', off);
    window.addEventListener('pointercancel', off);
    return () => {
      window.removeEventListener('pointerup', off);
      window.removeEventListener('pointercancel', off);
    };
  }, [held]);
  return (
    <div ref={box} className="ws-doors" role="dialog" aria-label={t('doors')} data-open={open ?? undefined}>
      <h1 className="k-sr">{t('doors')}</h1>
      {room.h ? DOORS.map(({ door, cut, size, x, turn }, i) => {
        const { height } = rest[i]!;
        const inner = height - (i ? 0 : safe);
        return (
          <button key={door} ref={(el) => { rows.current[i] = el; }} type="button" className="ws-door" {...barwa(DOOR_HUE[door])} style={{ height: room.h + 80 }} disabled={open !== null}
            onPointerDown={() => { setHeld(i); feel('ugiecie'); }} onClick={() => { feel('zatrzask'); onPick(door); }}>
            <span className="ws-door-in" style={{ top: i ? 0 : safe, height: inner }}>
              <Nazwa as="b" lines={3} max={(inner > 170 ? 46 : 38) / zoom()} width={room.w * 0.56} height={inner - 26}>{t(door)}</Nazwa>
              <i style={{ left: `${x * 100}%` }}><Wycinek cut={cut} size={inner * size} turn={turn} /></i>
            </span>
          </button>
        );
      }) : null}
    </div>
  );
}
