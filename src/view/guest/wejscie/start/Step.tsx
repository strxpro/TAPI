/** One question on the whole screen: the words, the thing to do, the button by the thumb. */
import { useEffect, useRef, type ReactNode } from 'react';
import { IconButton, Nazwa, TextButton, zoom } from '../../../kit';
import { useT } from '../../../i18n/core';
import { play } from './copy';

export interface StepProps {
  ask: string;
  sub?: ReactNode;
  children?: ReactNode;
  foot: ReactNode;
  onBack?: (() => void) | undefined;
  /** A step that may be left for later. */
  skip?: { word: string; run(): void } | undefined;
  onSubmit?: (() => void) | undefined;
  /** Letters of the question, px. */
  most?: number;
}
export function Step({ ask, sub, children, foot, onBack, skip, onSubmit, most = 54 }: StepProps) {
  const t = useT(play);
  const box = useRef<HTMLFormElement>(null);
  // The field takes the cursor itself; without one the question is read out first.
  useEffect(() => {
    if (!box.current?.contains(document.activeElement)) box.current?.querySelector<HTMLElement>('[data-ask]')?.focus({ preventScroll: true });
  }, []);
  return (
    <form ref={box} className="ws-step" noValidate onSubmit={(event) => { event.preventDefault(); onSubmit?.(); }}>
      <header>
        {onBack ? <IconButton icon="back" label={t('back')} look="soft" onPress={onBack} /> : <span />}
        {skip ? <TextButton onPress={skip.run}>{skip.word}</TextButton> : null}
      </header>
      <div className="ws-step-body">
        <div data-ask="" tabIndex={-1} className="ws-ask"><Nazwa as="h1" lines={3} max={most / zoom()}>{ask}</Nazwa></div>
        {sub ? <p className="ws-sub">{sub}</p> : null}
        {children}
      </div>
      <footer>{foot}</footer>
      {/* Enter on the keyboard of the phone. */}
      <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
    </form>
  );
}
