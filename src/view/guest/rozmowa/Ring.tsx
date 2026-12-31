/** What a held message offers: the reactions come out round the finger, which slides on to one and lets go, and below lies everything else. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ReactionKey } from '../../api/contract';
import { REACTIONS } from '../../config/business';
import { onBack } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { feel, Wachlarz, type WachlarzChoice } from '../../kit';
import { buttonsOf, slideOver } from '../../kit/slideOver';
import { clamp } from '../../motion';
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

interface Spot { at: { x: number; y: number }; w: number; h: number; top: number; low: number; hole: { x: number; y: number; w: number; h: number }; round: [number, number, number, number] }
/** Everything but the message: it stays as it was, with its own corners. */
const around = ({ w, h, hole: { x, y, w: a, h: b }, round: [tl, tr, br, bl] }: Spot): string =>
  `path(evenodd, 'M0 0H${w}V${h}H0ZM${x + tl} ${y}h${a - tl - tr}a${tr} ${tr} 0 0 1 ${tr} ${tr}v${b - tr - br}a${br} ${br} 0 0 1 ${-br} ${br}h${br + bl - a}a${bl} ${bl} 0 0 1 ${-bl} ${-bl}v${bl + tl - b}a${tl} ${tl} 0 0 1 ${tl} ${-tl}Z')`;

export function Ring({ held, room, mine, deeds, onReact, onClose }: { held: Held; room: HTMLElement; mine: ReactionKey | null; /** `null`: only what can be done, no reactions. */ onReact: ((key: ReactionKey | null) => void) | null; deeds: readonly Deed[]; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const [asks, setAsks] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [leaves, setLeaves] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const latest = useRef({ onClose });
  latest.current = { onClose };
  const [before] = useState(mine);
  const choices = useMemo<WachlarzChoice<ReactionKey>[]>(() => KEYS.map((key) => ({ key, name: f.pick(REACTIONS[key]), sign: <Glyph name={REACTION_GLYPH[key]} size={27} weight={2.6} />, hue: REACTION_HUE[key] })), [f]);

  useLayoutEffect(() => {
    const [all, one] = [room.getBoundingClientRect(), held.bubble.getBoundingClientRect()];
    // A sheet that grows makes the room smaller than it is: count in its own pixels.
    const zoom = all.width / room.offsetWidth || 1;
    const low = menu.current?.offsetTop ?? room.offsetHeight;
    const top = clamp((one.top - all.top) / zoom, 8, low - 40);
    const height = Math.min((one.bottom - all.top) / zoom, low - 10) - top;
    const style = getComputedStyle(held.bubble);
    const corner = (side: string) => Math.max(4, Math.min(parseFloat(style.getPropertyValue(`border-${side}-radius`)) || 0, height / 2 - 1));
    setSpot({
      at: { x: (held.x - all.left) / zoom, y: (held.y - all.top) / zoom }, w: room.offsetWidth, h: room.offsetHeight, low, top: ((room.querySelector('.t-head')?.getBoundingClientRect().bottom ?? all.top + 60) - all.top) / zoom - 52,
      hole: { x: (one.left - all.left) / zoom, y: top, w: one.width / zoom, h: height },
      round: [corner('top-left'), corner('top-right'), corner('bottom-right'), corner('bottom-left')],
    });
  }, [held, room]);

  useEffect(() => {
    const back = document.activeElement;
    if (held.finger === null) face.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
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
      if (held.finger === null && back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [held]);

  // Without reactions the finger that holds still slides on to a deed.
  useEffect(() => {
    if (onReact || held.finger === null) return;
    const { find, near } = buttonsOf(menu.current);
    return slideOver<HTMLElement>({ finger: held.finger, from: held, find, near, end: (button, moved) => (button ? button.click() : moved && latest.current.onClose()) });
  }, [held]);

  const hole = spot?.hole;
  return (
    <div className="t-ring" role="dialog" aria-modal="true" aria-label={t('actions')} data-own-drag="" data-leaves={leaves || undefined} ref={face}>
      <button type="button" className="t-dim" aria-label={t('close')} tabIndex={-1} onClick={onClose} style={spot ? { clipPath: around(spot) } : undefined} />
      {hole && spot ? <span className="t-frame" aria-hidden="true" style={{ transform: `translate(${hole.x - 6}px, ${hole.y - 6}px)`, width: hole.w + 12, height: hole.h + 12, borderRadius: spot.round.map((one) => `${one + 6}px`).join(' ') }} /> : null}
      {spot && onReact ? (
        <Wachlarz label={t('react')} choices={choices} value={before} at={spot.at} finger={held.finger} room={room} over={spot.hole} roof={spot.top} floor={spot.low} beside={() => menu.current}
          onPick={(key) => onReact(before === key ? null : key)} onLeave={() => setLeaves(true)} onClose={() => latest.current.onClose()} />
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
