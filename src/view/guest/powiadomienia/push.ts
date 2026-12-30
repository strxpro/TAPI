/** The phone's own permission, and its address for pushes. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { data } from '../../api';
import { boot, notify, on } from '../../feel/bridge';

/**
 *  browser   pushes never come here
 *  ask       may be asked now
 *  blocked   only the phone's settings help
 *  ready     allowed and registered
 *  no_push   allowed, but this build receives nothing from outside
 *  unsent    allowed, but the server does not know this phone yet
 */
export type PushState = 'unknown' | 'browser' | 'ask' | 'blocked' | 'ready' | 'no_push' | 'unsent';

async function register(): Promise<PushState> {
  try {
    const push = await notify.token();
    if (push.token === null) return push.reason === 'offline' ? 'unsent' : push.reason === 'permission' ? 'ask' : 'no_push';
    await data.call('push.register', { token: push.token, platform: push.platform });
    return 'ready';
  } catch {
    return 'unsent';
  }
}

export function usePush(active: boolean, signedIn: boolean): { state: PushState; busy: boolean; ask: () => Promise<PushState> } {
  const [state, setState] = useState<PushState>(boot.can.push === 'browser' ? 'browser' : 'unknown');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const look = useCallback(async () => {
    if (boot.can.push === 'browser' || running.current) return;
    try {
      const now = await notify.permission();
      setState(now === 'blocked' ? 'blocked' : now === 'granted' ? (signedIn ? await register() : 'ready') : 'ask');
    } catch {
      setState('no_push');
    }
  }, [signedIn]);
  // Coming back from the phone's settings the answer may be another one.
  useEffect(() => {
    if (!active) return;
    void look();
    return on('active', (app) => void (app.active && look()));
  }, [active, look]);

  const ask = useCallback(async (): Promise<PushState> => {
    if (running.current) return 'unknown';
    running.current = true;
    setBusy(true);
    let next: PushState = 'no_push';
    try {
      const answer = await notify.ask();
      next = answer === 'granted' ? await register() : answer === 'blocked' ? 'blocked' : 'ask';
    } catch {
      // This phone has nothing to ask with.
    }
    running.current = false;
    setBusy(false);
    setState(next);
    return next;
  }, []);
  return { state, busy, ask };
}
