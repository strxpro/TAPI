/** What the screens of these four folders share: a read that failed, the end of a list, a slow finger on the keyboard. */
import { useEffect, useRef, useState } from 'react';
import { useProblem, type Pages } from '../../api';
import { useLocale } from '../../i18n/core';
import { glossary, type Glossary } from '../../i18n/glossary';
import { Block, Button, feel, Hold, Offline, Problem, Stack, Text, type HoldProps } from '../../kit';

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
  return (
    <Block tone="open" grow={0} pad="16px 20px" role="alert">
      <Text kind="body">{problem.title}</Text>
      <Text kind="small">{problem.body}</Text>
    </Block>
  );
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
  if (pages.moreError) return <Button tone="block" onPress={() => void pages.loadMore()} busy={pages.loadingMore}>{words.buttons.retry}</Button>;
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
 * the plain one stays full until `busy` has come and gone.
 */
export function HoldWhen({ ready, onMissing, onDone, ...hold }: HoldProps & { ready: boolean; onMissing(): void }) {
  const [round, setRound] = useState(0);
  const done = () => {
    if (ready) return onDone();
    feel('odmowa');
    onMissing();
    setRound((before) => before + 1);
  };
  return <Hold key={round} {...hold} onDone={done} />;
}
