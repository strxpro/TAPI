/** Taking something away with a way back. It leaves the screen now and the server when nobody has called it back. */
import { useEffect, useRef, useState } from 'react';
import type { Id } from '../../api/contract';
import { feel, say } from '../../kit';

const UNDO_MS = 5200;

export function useGoing(remove: (id: Id) => Promise<unknown>) {
  const [going, setGoing] = useState<Id | null>(null);
  const wait = useRef<{ id: Id; timer: ReturnType<typeof setTimeout> } | null>(null);
  const latest = useRef(remove);
  latest.current = remove;
  /** Now, not in a moment: something else is about to change the same list, or the screen closes. */
  const [commit] = useState(() => () => {
    const { current } = wait;
    if (!current) return;
    clearTimeout(current.timer);
    wait.current = null;
    void latest.current(current.id).then(() => setGoing((id) => (id === current.id ? null : id)));
  });
  useEffect(() => {
    // An app that is put away may never come back.
    const away = () => document.visibilityState === 'hidden' && commit();
    document.addEventListener('visibilitychange', away);
    return () => {
      document.removeEventListener('visibilitychange', away);
      commit();
    };
  }, [commit]);
  return {
    going,
    commit,
    remove(id: Id, words: string) {
      commit();
      setGoing(id);
      feel('odmowa');
      wait.current = { id, timer: setTimeout(commit, UNDO_MS) };
      say(words, {
        undo: () => {
          if (wait.current?.id !== id) return;
          clearTimeout(wait.current.timer);
          wait.current = null;
          setGoing(null);
          feel('cofnij');
        },
      });
    },
  };
}
