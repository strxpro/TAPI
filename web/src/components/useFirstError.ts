'use client';

import { useEffect, useRef } from 'react';

/** After an answer from the server the reader lands on the first mistake, or on the message. */
export function useFirstError(answer: unknown) {
  const form = useRef<HTMLFormElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const first = useRef(answer);
  useEffect(() => {
    if (first.current === answer) return;
    first.current = answer;
    const wrong = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (wrong ?? message.current)?.focus();
  }, [answer]);
  return { form, message };
}
