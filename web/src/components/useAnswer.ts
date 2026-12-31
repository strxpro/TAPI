'use client';

import { useActionState, useEffect, useState } from 'react';

/**
 * A form that survives a lost connection. A server action that gets no answer throws, and the error page would
 * take the place of everything that was typed: `lost` says what the form shows instead.
 * Before the script runs the form talks to the server by itself, so the first paint keeps the bare action.
 */
export function useAnswer<S>(send: (before: Awaited<S>, form: FormData) => Promise<S>, first: Awaited<S>, lost: (before: Awaited<S>, form: FormData) => S) {
  const [awake, wake] = useState(false);
  useEffect(() => wake(true), []);
  const careful = async (before: Awaited<S>, form: FormData): Promise<S> => {
    try {
      return await send(before, form);
    } catch (error) {
      // Only a broken connection is ours to explain. Anything else is a fault and belongs to the error page.
      if (navigator.onLine && !(error instanceof TypeError)) throw error;
      return lost(before, form);
    }
  };
  return useActionState<S, FormData>(awake ? careful : send, first);
}
