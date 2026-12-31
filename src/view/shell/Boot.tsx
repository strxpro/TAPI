/**
 * The first picture does not wait for the data: the opening is on screen first, the app is started behind it.
 * If the app cannot start at all, this says so and offers to try again.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { app as phone } from '../feel/bridge';
import { holdBackground, releaseBackground } from './calm';
import { Intro } from './Intro';
import { Stuck } from './Placeholder';
import { stage } from './Transitions';

// The page keeps the colour of the splash until there is something to see (intro.css): no white in between.
document.documentElement.dataset.splash = '';

/** Nobody looks at a hopping pin longer than that: then it says what is wrong and lets the person try again, ms. */
const PATIENCE = 12_000;

const Opening = createContext(false);
/** True until the last wave of the opening has passed the edges. */
export const useOpening = (): boolean => useContext(Opening);

export function Boot({ intro, load }: { intro: boolean; load: () => Promise<ReactNode> }) {
  const [opening, setOpening] = useState(() => {
    if (intro) holdBackground();
    return intro;
  });
  const [app, setApp] = useState<ReactNode>(null);
  const [failed, setFailed] = useState<Error | null>(null);

  useEffect(() => {
    let over = false;
    let slow: ReturnType<typeof setTimeout> | undefined;
    const fail = (error: unknown) => {
      if (over) return;
      clearTimeout(slow);
      console.error(error);
      setFailed(error instanceof Error ? error : new Error(String(error)));
      setOpening(false);
      stage.holdNav(false);
      releaseBackground();
      phone.ready();
    };
    const start = () => {
      slow = setTimeout(() => fail(new Error('the app has not started in time')), PATIENCE);
      load().then((node) => {
        if (over) return;
        clearTimeout(slow);
        // Late is still better than never: it takes the place of the apology.
        setFailed(null);
        setApp(node);
      }, fail);
    };
    if (intro) stage.holdNav(true);
    // One frame for the opening to be painted, then the heavy part.
    const frame = intro ? requestAnimationFrame(() => setTimeout(start)) : (start(), 0);
    return () => {
      over = true;
      clearTimeout(slow);
      cancelAnimationFrame(frame);
    };
    // The app is started once in its life.
  }, []);
  const seen = app !== null || failed !== null;
  useLayoutEffect(() => {
    if (seen && !opening) delete document.documentElement.dataset.splash;
  }, [seen, opening]);
  const go = useCallback(() => stage.holdNav(false), []);
  const end = useCallback(() => {
    setOpening(false);
    releaseBackground();
  }, []);
  return (
    <Opening value={opening}>
      <div className="boot">
        {failed ? <Stuck error={failed} retry={phone.restart} /> : app}
        {opening && <Intro ready={app !== null} onGo={go} onEnd={end} />}
      </div>
    </Opening>
  );
}
