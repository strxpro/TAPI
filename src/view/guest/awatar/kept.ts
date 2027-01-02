/** A field that keeps itself: when the fingers stop, when they leave it, and when the screen goes. */
import { useCallback, useEffect, useRef, useState } from 'react';

/** Long enough to finish a word. */
const PAUSE_MS = 900;
const SEEN_MS = 2_400;
const trim = (text: string): string => text.trim();

interface Options {
  /** What the server has. */
  truth: string;
  clean?: (text: string) => string;
  /** What is wrong with it, in a sentence. Nothing wrong is sent. */
  check?: (clean: string) => string | undefined;
  /** Why it was refused, in a sentence; `''` = the person changed their mind. */
  send(clean: string): Promise<string | null>;
}
export interface Kept {
  value: string;
  state: 'idle' | 'busy' | 'kept';
  error: string | undefined;
  onChange(value: string): void;
  onBlur(): void;
}

export function useKept({ truth, clean = trim, check, send }: Options): Kept {
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<Kept['state']>('idle');
  const [refused, setRefused] = useState('');
  /** Somebody in the middle of a word is not told that it is wrong. */
  const [left, setLeft] = useState(false);
  const latest = useRef({ draft, truth, clean, check, send });
  latest.current = { draft, truth, clean, check, send };
  const own = useRef({ pause: 0, seen: 0, busy: false, here: true, sent: null as string | null });

  const keep = useCallback(async (): Promise<void> => {
    const line = own.current;
    clearTimeout(line.pause);
    const now = latest.current;
    if (now.draft === null || line.busy) return;
    const value = now.clean(now.draft);
    if (value === now.truth || value === line.sent || now.check?.(value)) return;
    line.busy = true;
    line.sent = value;
    if (line.here) setState('busy');
    const why = await now.send(value).catch(() => '');
    line.busy = false;
    if (why !== null) line.sent = null;
    if (!line.here) return;
    setRefused(why ?? '');
    setState(why === null ? 'kept' : 'idle');
    clearTimeout(line.seen);
    if (why === null) {
      line.seen = window.setTimeout(() => setState('idle'), SEEN_MS);
      // What has been written in the meantime goes next.
      void keep();
    }
  }, []);

  // The server has it: from now on its word counts again.
  useEffect(() => {
    const line = own.current;
    if (line.sent === null || truth !== line.sent) return;
    line.sent = null;
    setDraft((now) => (now !== null && latest.current.clean(now) === truth && left ? null : now));
  }, [truth, left]);
  useEffect(() => {
    const line = own.current;
    line.here = true;
    return () => {
      void keep();
      line.here = false;
      clearTimeout(line.seen);
    };
  }, [keep]);

  const wrong = left && draft !== null ? check?.(clean(draft)) : undefined;
  return {
    value: draft ?? truth,
    state,
    error: wrong ?? (refused || undefined),
    onChange(value) {
      setDraft(value);
      setLeft(false);
      setRefused('');
      clearTimeout(own.current.pause);
      own.current.pause = window.setTimeout(() => void keep(), PAUSE_MS);
    },
    onBlur() {
      setLeft(true);
      void keep();
    },
  };
}
