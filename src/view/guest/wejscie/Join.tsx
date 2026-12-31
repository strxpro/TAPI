/**
 * From a sheet into the registration on the whole screen. It pours out of what was touched last (the sign that the code
 * is right, or the button), over the sheet; what lies under the sheet is not seen on the way. Also for somebody who
 * stopped half-way: the registration itself knows on which question.
 */
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { PIN, type Box } from '../../kit';
import type { RejestracjaProps } from '../rejestracja/Rejestracja';
import { Opening } from './start/Opening';
import './wejscie.css';

let found: ComponentType<RejestracjaProps> | null = null;
/** Called while the person is still typing the code, so nothing is waited for afterwards. */
export const readyToJoin = async (): Promise<ComponentType<RejestracjaProps>> => (found ??= (await import('../rejestracja/Rejestracja')).default);

/** A small pin in the middle of `el`, in the corner of the frame of the app. */
export function pinOn(el: Element | null | undefined, room: Element | null | undefined): Box | null {
  const box = el?.getBoundingClientRect();
  const frame = room?.getBoundingClientRect();
  if (!box || !frame || !box.width) return null;
  const w = 58;
  return { x: box.left - frame.left + box.width / 2 - w / 2, y: box.top - frame.top + box.height / 2 - (w * PIN) / 2, w, h: w * PIN };
}

const frame = (): Element => document.querySelector('.frame') ?? document.body;

/** Draws nothing until the registration is here: the sheet around it stays as it was. */
export function Join({ onDone, onLeave }: { onDone(): void; onLeave(): void }) {
  const mark = useRef<HTMLSpanElement>(null);
  const [Way, setWay] = useState<ComponentType<RejestracjaProps> | null>(() => found);
  const [from, setFrom] = useState<Box | null | undefined>(undefined);
  useEffect(() => {
    let gone = false;
    void readyToJoin().then((way) => { if (!gone) setWay(() => way); }, () => { if (!gone) onLeave(); });
    const room = mark.current?.closest('.sheet-room');
    setFrom(pinOn(room?.querySelector('.we-code-ok') ?? room?.querySelector('.sheet .k-button:last-of-type') ?? room?.querySelector('.sheet'), frame()));
    return () => { gone = true; };
  }, []);
  return (
    <span ref={mark} hidden>
      {Way && from !== undefined ? createPortal(<Opening className="we-join" from={from} onOpen={() => mark.current?.closest('.sheet-room')?.setAttribute('data-joined', '')}><Way onDone={onDone} onLeave={onLeave} /></Opening>, frame()) : null}
    </span>
  );
}
