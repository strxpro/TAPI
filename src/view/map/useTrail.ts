import { useCallback, useState } from 'react';
import type { Id } from '../api/contract';
import { storage } from '../feel/bridge';
import { pack, unpack, walk, type Footstep, type Trail } from './trail';

/** On this phone alone. */
const KEY = 'tapi.map.trail';

const read = (me: Id | null): Trail => {
  const saved = me ? storage.get(KEY) : null;
  return saved?.startsWith(`${me};`) ? unpack(saved.slice(me!.length + 1)) : [];
};

/** The path of this guest: `step` with every position of the phone, `forget` to wipe it. Another guest on the same phone starts anew. */
export function useTrail(me: Id | null): { trail: Trail; step: (at: Footstep) => void; forget: () => void } {
  const [state, setState] = useState(() => ({ me, trail: read(me), at: -Infinity }));
  if (state.me !== me) setState({ me, trail: read(me), at: -Infinity });
  const step = useCallback((at: Footstep) => {
    if (!me) return;
    setState((was) => {
      const now = Date.now();
      const trail = walk(was.trail, at, now - was.at);
      if (trail === was.trail || was.me !== me) return was;
      void storage.set(KEY, `${me};${pack(trail)}`);
      return { me, trail, at: now };
    });
  }, [me]);
  const forget = useCallback(() => {
    void storage.set(KEY, null);
    setState({ me, trail: [], at: -Infinity });
  }, [me]);
  return { trail: state.trail, step, forget };
}
