/** The time of a story: it runs while the picture can be seen and nobody holds it. A resting finger stops it, so does the button. */
import { useEffect, useRef, useState } from 'react';
import { feel } from '../../kit';
import { onTick } from '../../motion';

const EACH_MS = 5_000;
/** More words, more time. */
const LETTER_MS = 45;
/** A finger that stays longer wants to look, not to go on. */
const REST_MS = 220;

export interface ClockOptions {
  /** Changes with the story: the time begins anew. */
  id: string | undefined;
  text: string;
  running: boolean;
  /** A film keeps its own time: how much of it has been seen, 0–1. `null`: not yet known. `undefined`: no film, or it does not play. */
  film?(): number | null | undefined;
  onEnd(): void;
}

export function useClock({ id, text, running, film, onEnd }: ClockOptions) {
  const [held, setHeld] = useState(false);
  const [stopped, setStopped] = useState(false);
  const line = useRef<HTMLElement>(null);
  const spent = useRef(0);
  const rested = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ onEnd, film });
  latest.current = { onEnd, film };
  useEffect(() => {
    spent.current = 0;
  }, [id]);

  const time = EACH_MS + text.length * LETTER_MS;
  const goes = running && !held && !stopped;
  useEffect(() => {
    if (!goes) return;
    return onTick((dt) => {
      const own = latest.current.film?.();
      if (own === undefined) spent.current += dt * 1000;
      const part = own !== undefined ? (own ?? 0) : Math.min(1, spent.current / time);
      if (line.current) line.current.style.transform = `scaleX(${part.toFixed(4)})`;
      if (part < 1) return true;
      spent.current = 0;
      latest.current.onEnd();
      return false;
    });
  }, [goes, time, id]);

  const lift = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHeld(false);
  };
  useEffect(() => {
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    return () => {
      lift();
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', lift);
    };
  }, []);

  return {
    line, held, stopped,
    /** The finger rested: its end is no tap. */
    rested,
    again: () => void (spent.current = 0),
    toggle: () => { feel('dotyk'); setStopped((was) => !was); },
    hold: () => {
      rested.current = false;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        rested.current = true;
        feel('ugiecie');
        setHeld(true);
      }, REST_MS);
    },
    /** It became a pull. */
    lift,
  };
}
