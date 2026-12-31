/** What a held message offers: the reactions stand around the finger, which may slide on to one of them, and below lies everything else. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ReactionKey } from '../../api/contract';
import { REACTIONS } from '../../config/business';
import { onBack } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { feel } from '../../kit';
import { clamp } from '../../motion';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Glyph, REACTION_GLYPH } from './glyphs';
import type { Held } from './List';
import { REACTION_HUE } from './look';

export interface Deed {
  id: string;
  name: string;
  sign: ReactNode;
  run(): void;
  /** Asks once more, with these words, on the same place. */
  sure?: string;
}
const KEYS = Object.keys(REACTIONS) as ReactionKey[];
const RADIUS = 124;
const HALF = 27;
/** The arc ends just below the finger on both sides, so the message itself stays readable. */
const [FROM, TO] = [187, -7];
const NEAR = 46;

export function Ring({ held, room, mine, deeds, onReact, onClose }: { held: Held; room: HTMLElement; mine: ReactionKey | null; /** `null`: only what can be done, no reactions. */ onReact: ((key: ReactionKey | null) => void) | null; deeds: readonly Deed[]; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const [near, setNear] = useState<ReactionKey | null>(null);
  const [asks, setAsks] = useState<string | null>(null);
  const [spot, setSpot] = useState<{ cx: number; cy: number; up: boolean; hole: { x: number; y: number; w: number; h: number }; w: number; h: number } | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const latest = useRef({ onReact, onClose, near, mine });
  latest.current = { onReact, onClose, near, mine };

  useLayoutEffect(() => {
    const [all, one] = [room.getBoundingClientRect(), held.bubble.getBoundingClientRect()];
    // A sheet that grows makes the room smaller than it is: count in its own pixels.
    const zoom = all.width / room.offsetWidth || 1;
    const low = room.offsetHeight - (menu.current ? room.offsetHeight - menu.current.offsetTop : 0);
    const x = (held.x - all.left) / zoom;
    const y = (held.y - all.top) / zoom;
    const up = y > RADIUS + HALF + 60;
    const top = clamp((one.top - all.top) / zoom, 8, low - 40);
    setSpot({
      cx: clamp(x, RADIUS + HALF + 6, room.offsetWidth - RADIUS - HALF - 6), cy: up ? Math.min(y, low - HALF - 52) : Math.max(y, 90), up, w: room.offsetWidth, h: room.offsetHeight,
      hole: { x: (one.left - all.left) / zoom, y: top, w: one.width / zoom, h: Math.min((one.bottom - all.top) / zoom, low - 8) - top },
    });
  }, [held, room]);

  const places = KEYS.map((key, i) => {
    const angle = ((FROM + ((TO - FROM) * i) / (KEYS.length - 1)) * Math.PI) / 180;
    return { key, x: Math.cos(angle) * RADIUS, y: -Math.sin(angle) * RADIUS * (spot?.up === false ? -1 : 1) };
  });
  const pick = (key: ReactionKey) => {
    feel('reakcja');
    latest.current.onReact?.(latest.current.mine === key ? null : key);
    latest.current.onClose();
  };

  // The same finger that held the bubble chooses, without letting go.
  useEffect(() => {
    if (!held.finger || !spot || !onReact) return;
    const zoom = room.getBoundingClientRect();
    const find = (event: PointerEvent): ReactionKey | null => {
      const [x, y] = [event.clientX - zoom.left - spot.cx, event.clientY - zoom.top - spot.cy];
      const best = places.map((one) => ({ key: one.key, far: Math.hypot(one.x - x, one.y - y) })).sort((a, b) => a.far - b.far)[0];
      return best && best.far < NEAR ? best.key : null;
    };
    const move = (event: PointerEvent) => {
      const key = find(event);
      if (key !== latest.current.near) {
        if (key) feel('przeskok');
        setNear(key);
      }
    };
    const up = (event: PointerEvent) => {
      const key = event.type === 'pointerup' ? find(event) : null;
      off();
      setNear(null);
      if (key) pick(key);
    };
    const off = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return off;
    // One finger, one place.
  }, [spot]);

  useEffect(() => {
    const back = document.activeElement;
    if (!held.finger) face.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const keys = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      latest.current.onClose();
    };
    window.addEventListener('keydown', keys, true);
    const offBack = onBack(() => latest.current.onClose());
    return () => {
      window.removeEventListener('keydown', keys, true);
      offBack();
      if (!held.finger && back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [held]);

  const hole = spot?.hole;
  return (
    <div className="t-ring" role="dialog" aria-modal="true" aria-label={t('actions')} data-own-drag="" ref={face}>
      <button type="button" className="t-dim" aria-label={t('close')} tabIndex={-1} onClick={onClose} style={hole && spot ? { clipPath: `path(evenodd, 'M0 0H${spot.w}V${spot.h}H0ZM${hole.x - 4} ${hole.y - 4}h${hole.w + 8}v${hole.h + 8}h${-hole.w - 8}Z')` } : undefined} />
      {hole ? <span className="t-frame" aria-hidden="true" style={{ transform: `translate(${hole.x - 7}px, ${hole.y - 7}px)`, width: hole.w + 14, height: hole.h + 14 }} /> : null}
      {spot && onReact ? (
        <div className="t-arc" role="group" aria-label={t('react')} style={{ transform: `translate(${spot.cx}px, ${spot.cy}px)` }}>
          {places.map(({ key, x, y }, i) => (
            <button key={key} type="button" aria-label={f.pick(REACTIONS[key])} aria-pressed={mine === key} data-near={near === key || undefined} style={{ '--x': `${x.toFixed(1)}px`, '--y': `${y.toFixed(1)}px`, '--turn': i } as CSSProperties} {...barwa(REACTION_HUE[key])} onClick={() => pick(key)}>
              <span><Glyph name={REACTION_GLYPH[key]} size={27} weight={2.6} /></span>
              {near === key ? <b>{f.pick(REACTIONS[key])}</b> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div ref={menu} className="t-deeds" role="group" aria-label={t('actions')} style={{ '--n': deeds.length > 5 ? Math.ceil(deeds.length / 2) : deeds.length } as CSSProperties}>
        {deeds.map(({ id, name, sign, run, sure }) => (
          <button key={id} type="button" data-press="" data-deed={id} data-asks={asks === id || undefined} onClick={() => {
            if (sure && asks !== id) {
              feel('opor');
              return setAsks(id);
            }
            feel('dotyk');
            onClose();
            run();
          }}>{sign}<b>{asks === id ? sure : name}</b></button>
        ))}
      </div>
    </div>
  );
}
