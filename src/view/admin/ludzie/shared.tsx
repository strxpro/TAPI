/** What the screens of these four folders share: a read that failed, the end of a list, a slow finger on the keyboard. */
import { useEffect, useRef, useState } from 'react';
import { useProblem, type Pages } from '../../api';
import { useLocale } from '../../i18n/core';
import { glossary, type Glossary } from '../../i18n/glossary';
import { Button, feel, Offline, Problem, Stack } from '../../kit';
import { HoldButton, Warn } from '../parts';

export const useWords = (): Glossary => glossary[useLocale()];

/** An error with a way out. Without network it is not a failure of ours, so it looks different. */
export function Trouble({ error, onAgain, height }: { error: unknown; onAgain(): void; height?: number }) {
  const problem = useProblem(error);
  const size = height === undefined ? {} : { height };
  if (!problem) return null;
  const state = (error as { code?: string }).code === 'offline'
    ? <Offline onAgain={onAgain} {...size} />
    : <Problem title={problem.title} {...(problem.retry && { onAgain })} {...size}>{problem.body}</Problem>;
  // Alone on a screen it takes the whole of it.
  return height === undefined ? <Stack>{state}</Stack> : state;
}

/** One sentence under a form that was refused for a reason no field explains. */
export function Refused({ error }: { error: unknown }) {
  const problem = useProblem(error);
  if (!problem || Object.keys(problem.fields).length > 0) return null;
  return <Warn role="alert"><b>{problem.title}</b><br />{problem.body}</Warn>;
}

/** Asks for the next page a screen before the end is seen. */
export function More({ pages }: { pages: Pages<unknown> }) {
  const words = useWords();
  const el = useRef<HTMLDivElement>(null);
  const load = useRef(pages.loadMore);
  load.current = pages.loadMore;
  const waits = pages.hasMore && !pages.moreError;
  const count = (pages.data as { items?: unknown[] } | undefined)?.items?.length ?? 0;
  useEffect(() => {
    const at = el.current;
    if (!at || !waits) return;
    const eye = new IntersectionObserver(([seen]) => seen?.isIntersecting && void load.current(), { rootMargin: '900px' });
    eye.observe(at);
    return () => eye.disconnect();
  }, [waits, count]);
  if (pages.moreError) return <Button look="quiet" onPress={() => void pages.loadMore()} busy={pages.loadingMore}>{words.buttons.retry}</Button>;
  return pages.hasMore ? <div ref={el} style={{ height: 1 }} /> : null;
}

/** What was typed, once the fingers rest. */
export function useSlow(value: string, ms = 220): string {
  const [slow, setSlow] = useState(value);
  useEffect(() => {
    if (value === slow) return;
    if (!value) return setSlow('');
    const timer = setTimeout(() => setSlow(value), ms);
    return () => clearTimeout(timer);
  }, [value, slow, ms]);
  return slow;
}

/**
 * A hold that needs something first, e.g. a reason. Held too early it says what is missing and empties again;
 * the plain one says so by itself only when the server refuses.
 */
export function HoldWhen({ ready, onMissing, onDone, ...hold }: Parameters<typeof HoldButton>[0] & { ready: boolean; onMissing(): void }) {
  const done = () => {
    if (ready) return onDone();
    feel('odmowa');
    onMissing();
    return false;
  };
  return <HoldButton {...hold} onDone={done} />;
}
