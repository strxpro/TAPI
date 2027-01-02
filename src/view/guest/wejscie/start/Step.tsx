/** One thing on the whole screen: how far one is, the words, the thing to do, the button by the thumb. */
import { useEffect, useRef, type ReactNode } from 'react';
import { IconButton, Nazwa, TextButton, zoom } from '../../../kit';
import { useT } from '../../../i18n/core';
import { play } from './copy';
import { useInFront } from './Pages';

/** `at` counts from 1. `said`: the numbers stand there too, not only the line. */
export interface Progress { at: number; of: number; said?: boolean }
/** On a low phone the words leave the room to the thing under them, px. */
const LOW = 700;
export interface StepProps {
  ask: string;
  sub?: ReactNode;
  children?: ReactNode;
  foot: ReactNode;
  onBack?: (() => void) | undefined;
  /** A step that may be left for later. */
  skip?: { word: string; run(): void } | undefined;
  progress?: Progress | undefined;
  onSubmit?: (() => void) | undefined;
  /** Letters of the question, px. */
  most?: number;
  /** The thing to do takes all the room that is left, and nothing scrolls. */
  whole?: boolean;
}
export function Step({ ask, sub, children, foot, onBack, skip, progress, onSubmit, most = 54, whole = false }: StepProps) {
  const t = useT(play);
  const box = useRef<HTMLFormElement>(null);
  const front = useInFront();
  // The field takes the cursor itself; without one the question is read out first.
  useEffect(() => {
    if (front && !box.current?.contains(document.activeElement)) box.current?.querySelector<HTMLElement>('[data-ask]')?.focus({ preventScroll: true });
  }, [front]);
  return (
    <form ref={box} className="ws-step" data-whole={whole || undefined} noValidate onSubmit={(event) => { event.preventDefault(); onSubmit?.(); }}>
      <header>
        {onBack ? <IconButton icon="back" label={t('back')} look="soft" onPress={onBack} /> : <span />}
        {progress ? <Way {...progress} /> : <span />}
        {skip ? <TextButton onPress={skip.run}>{skip.word}</TextButton> : <span />}
      </header>
      <div className="ws-step-body">
        <div data-ask="" tabIndex={-1} className="ws-ask"><Nazwa as="h1" lines={whole && window.innerHeight < LOW ? 2 : 3} max={most / zoom()}>{ask}</Nazwa></div>
        {sub ? <p className="ws-sub">{sub}</p> : null}
        {children}
      </div>
      <footer>{foot}</footer>
      {/* Enter on the keyboard of the phone. */}
      <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
    </form>
  );
}

/** A line in as many pieces as there are steps. */
function Way({ at, of, said }: Progress) {
  const t = useT(play);
  return (
    <div className="ws-way" role="img" aria-label={t('scene', { at, of })}>
      {said ? <b aria-hidden="true">{t('scene', { at, of })}</b> : null}
      <span aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} data-on={i < at || undefined} />)}</span>
    </div>
  );
}
