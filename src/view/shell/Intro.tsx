/**
 * The first picture, in the colour of the splash of the phone (app.json): the word stands up, its pin lands on the "i",
 * and when the app behind it is ready the picture goes. It waits for no network. A touch skips the drawing.
 */
import { useEffect, useRef, useState } from 'react';
import { app } from '../feel/bridge';
import { feel } from '../feel/feel';
import { calm } from '../motion/spring';
import { barwa, look } from '../theme';
import { Logo } from './Logo';
import './intro.css';

/** The pin has landed; from here the picture may go. */
const DRAWN_MS = 880;
const LEAVES_MS = 260;
/** The yellow of the sign. */
const SUN = 92;

interface Props {
  /** The picture goes: the bottom bar may come up. */
  onGo: () => void;
  onEnd: () => void;
  /** The screen underneath is there. */
  ready: boolean;
}

export function Intro({ onGo, onEnd, ready }: Props) {
  const [drawn, setDrawn] = useState(false);
  const calls = useRef({ onGo, onEnd });
  calls.current = { onGo, onEnd };
  const leaving = drawn && ready;

  useEffect(() => {
    // The splash of the phone may go: the first picture is here, in the same colour.
    const frame = requestAnimationFrame(() => app.ready());
    const timer = setTimeout(() => setDrawn(true), calm() ? 500 : DRAWN_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (!leaving) return;
    feel('klocek');
    calls.current.onGo();
    const timer = setTimeout(() => calls.current.onEnd(), LEAVES_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div className="intro" {...barwa(SUN)} data-theme={look()} data-leaving={leaving || undefined} role="img" aria-label="TAPI" onPointerDown={() => setDrawn(true)}>
      <Logo width={214} pin={look() === 'dark' ? 'sun' : 'ink'} draw />
    </div>
  );
}
