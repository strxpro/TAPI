/**
 * The first picture does not wait for the data: the opening is on screen first, the app is started behind it.
 * If the app cannot start at all, this says so and offers to try again.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { app as phone } from '../feel/bridge';
import { Intro } from './Intro';
import { Stuck } from './Placeholder';
import { stage } from './Transitions';

const Opening = createContext(false);
/** True until the last block of the opening has landed. */
export const useOpening = (): boolean => useContext(Opening);

export function Boot({ intro, load }: { intro: boolean; load: () => Promise<ReactNode> }) {
  const [opening, setOpening] = useState(intro);
  const [app, setApp] = useState<ReactNode>(null);
  const [failed, setFailed] = useState<Error | null>(null);

  useEffect(() => {
    let over = false;
    const start = () => {
      load().then(
        (node) => over || setApp(node),
        (error: unknown) => {
          if (over) return;
          console.error(error);
          setFailed(error instanceof Error ? error : new Error(String(error)));
          setOpening(false);
          phone.ready();
        },
      );
    };
    if (intro) stage.holdNav(true);
    // One frame for the opening to be painted, then the heavy part.
    const frame = intro ? requestAnimationFrame(() => setTimeout(start)) : (start(), 0);
    return () => {
      over = true;
      cancelAnimationFrame(frame);
    };
    // The app is started once in its life.
  }, []);
  const go = useCallback(() => stage.holdNav(false), []);
  const end = useCallback(() => setOpening(false), []);
  return (
    <Opening value={opening}>
      <div className="boot">
        {failed ? <Stuck error={failed} retry={phone.restart} /> : app}
        {opening && <Intro ready={app !== null} onGo={go} onEnd={end} />}
      </div>
    </Opening>
  );
}
