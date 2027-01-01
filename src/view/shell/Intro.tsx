/**
 * The first picture, in the colour of the splash of the phone (app.json): the ball that becomes the pin, and through the
 * pin the real first screen (intro/play.ts). Always from its beginning: in full the first time on this phone, brisker
 * later, calm for people who asked the phone for less motion. It waits for no network, and a touch goes through the rest of it quickly.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { app, storage } from '../feel/bridge';
import { feel } from '../feel/feel';
import { calm } from '../motion/spring';
import { INK, look, tones, WORLD_HUE } from '../theme';
import { play, type Mode, type Paints, type Play } from './intro/play';
import './intro.css';

const KEY = 'shell.intro';
/** The yellow of the sign. */
const SUN = 92;
/** The papers of the city, from outside in: food, sweets, the evening, shops, and the sun again. None of them is green. */
const WAVES = [37, 355, 293, 232, SUN] as const;

function paints(): Paints {
  const sun = tones(SUN).full;
  const waves = WAVES.map((hue) => tones(hue).full);
  return look() === 'dark' ? { paper: INK, ink: tones(WORLD_HUE.guest, 'dark').ink, pin: sun, waves } : { paper: sun, ink: INK, pin: INK, waves };
}
const modeNow = (): Mode => (calm() ? 'calm' : storage.get(KEY) === null ? 'full' : 'again');

interface Props {
  /** The screen begins to show through the pin: the bottom bar may come up. */
  onGo: () => void;
  onEnd: () => void;
  /** The screen underneath is there. */
  ready: boolean;
}

export function Intro({ onGo, onEnd, ready }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const playing = useRef<Play>(null);
  const calls = useRef({ onGo, onEnd });
  calls.current = { onGo, onEnd };
  const [dress] = useState(paints);
  const [there] = useState(() => {
    let settle = (): void => undefined;
    const promise = new Promise<void>((resolve) => { settle = resolve; });
    return { promise, settle };
  });

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const mode = modeNow();
    const now = play({
      box: element, mode, paints: dress, feel, ready: there.promise,
      host: () => element.parentElement?.querySelector<HTMLElement>(':scope > .frame') ?? null,
      onShow: () => calls.current.onGo(),
    });
    playing.current = now;
    // The splash of the phone may go: the first picture is here, in the same colour.
    const frame = requestAnimationFrame(() => app.ready());
    void now.start().then(() => {
      if (mode === 'full') void storage.set(KEY, '1').catch(() => {});
      calls.current.onEnd();
    });
    return () => {
      cancelAnimationFrame(frame);
      now.end();
    };
    // Once in the life of the app.
  }, []);
  useEffect(() => {
    if (!ready) return;
    // Two frames: the screen is painted under the welcome before anybody looks at it.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => there.settle()); });
    return () => cancelAnimationFrame(frame);
  }, [ready, there]);

  return <div ref={box} className="intro" style={{ background: dress.paper }} role="img" aria-label="TAPI" onPointerDown={() => playing.current?.hurry()} />;
}
