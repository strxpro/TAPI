/** The phone is listened to only while the card is on the screen. */
import { useEffect, useRef, useState } from 'react';
import { motion, on } from '../../feel/bridge';

/** Safari asks for leave, and only right after a touch. */
const mustAsk = (): boolean => typeof DeviceMotionEvent !== 'undefined' && 'requestPermission' in DeviceMotionEvent;

export function useShake(live: boolean, onShake: (force: number) => void): { works: boolean; ask: (() => void) | null } {
  const [works, setWorks] = useState(false);
  const [asks, setAsks] = useState(false);
  const latest = useRef(onShake);
  latest.current = onShake;
  useEffect(() => {
    if (!live) return;
    let gone = false;
    const answer = (said: string) => {
      if (gone) return;
      setWorks(said === 'granted');
      setAsks(said !== 'granted' && mustAsk());
    };
    void motion.watch({ on: true }).then(answer, () => answer('unavailable'));
    const off = on('shake', ({ force }) => latest.current(force));
    return () => {
      gone = true;
      off();
      void motion.watch({ on: false }).catch(() => {});
    };
  }, [live]);
  const ask = () => void motion.watch({ on: true }).then((said) => { setWorks(said === 'granted'); setAsks(said !== 'granted'); }, () => setAsks(false));
  return { works, ask: asks ? ask : null };
}
