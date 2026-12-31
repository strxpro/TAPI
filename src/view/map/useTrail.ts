import { useCallback, useState } from 'react';
import type { DateKey, Id } from '../api/contract';
import { storage } from '../feel/bridge';
import { dayOf, pack, unpack, walk, type Footstep, type Trail } from './trail';

/** On this phone alone. */
const KEY = 'tapi.map.trail';
/** The steps of one day alone, for the postcard of the day (guest/pocztowka). On this phone too. */
const DAY = 'tapi.map.trail.day';

const read = (me: Id | null): Trail => {
  const saved = me ? storage.get(KEY) : null;
  return saved?.startsWith(`${me};`) ? unpack(saved.slice(me!.length + 1)) : [];
};

export const dayTrail = (me: Id, day: DateKey): Trail => {
  const [saved, head] = [storage.get(DAY), `${me};${day};`];
  return saved?.startsWith(head) ? unpack(saved.slice(head.length)) : [];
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
      const day = dayOf(now);
      void storage.set(DAY, `${me};${day};${pack(walk(dayTrail(me, day), at, now - was.at))}`);
      return { me, trail, at: now };
    });
  }, [me]);
  const forget = useCallback(() => {
    void storage.set(KEY, null);
    void storage.set(DAY, null);
    setState({ me, trail: [], at: -Infinity });
  }, [me]);
  return { trail: state.trail, step, forget };
}
