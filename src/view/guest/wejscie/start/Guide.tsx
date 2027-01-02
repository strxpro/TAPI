/** What TAPI is for, in four moves: one plain sentence, a piece of the real app, and a hand that shows what to do with it. */
import { useCallback, useEffect, useRef, useState, type FC } from 'react';
import { usedStep } from '../../../api/usage';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { Button, feel } from '../../../kit';
import { play } from './copy';
import { Meet, Scratch, See, Tap, type FragmentProps } from './Fragments';
import { Pages, usePages } from './Pages';
import { Step } from './Step';

type Part = 'see' | 'tap' | 'scratch' | 'meet';
const PARTS: readonly { id: Part; hue: number; View: FC<FragmentProps> }[] = [
  { id: 'see', hue: 355, View: See },
  { id: 'tap', hue: 37, View: Tap },
  { id: 'scratch', hue: 268, View: Scratch },
  { id: 'meet', hue: 203, View: Meet },
];
const numberOf = (id: Part): number => PARTS.findIndex((part) => part.id === id);
/** So long one sees what came of it before the button asks for more, ms. */
const SEEN_MS = 700;

export interface GuideProps {
  /** Back from the account: the last move is there again. */
  atEnd: boolean;
  /** Somebody else has the phone's „back” now. */
  covered: boolean;
  onEnd(): void;
  /** In the last move, for somebody without an account. */
  onAccount?: (() => void) | undefined;
  /** Before the first move there is the greeting. */
  onBackOut(): void;
}
export function Guide({ atEnd, covered, onEnd, onAccount, onBackOut }: GuideProps) {
  const t = useT(play);
  const pages = usePages<Part>(() => (atEnd ? 'meet' : 'see'));
  const { at, go, back } = pages;
  const [done, setDone] = useState<ReadonlySet<Part>>(() => new Set(atEnd ? PARTS.map(({ id }) => id) : []));
  const before = (id: Part): Part | null => PARTS[numberOf(id) - 1]?.id ?? null;
  const last = useCallback(() => {
    feel('cofnij');
    const prev = before(at);
    if (prev) back(prev);
    else onBackOut();
  }, [at, back, onBackOut]);
  const latest = useRef(last);
  latest.current = last;
  useEffect(() => (covered ? undefined : onBack(() => latest.current())), [covered]);
  useEffect(() => usedStep(`guide${numberOf(at) + 1}` as 'guide1'), [at]);

  const tried = useRef(new Map<Part, () => void>()).current;
  const triedOf = (id: Part) => {
    if (!tried.has(id)) tried.set(id, () => void setTimeout(() => setDone((old) => (old.has(id) ? old : new Set([...old, id]))), SEEN_MS));
    return tried.get(id)!;
  };
  return (
    <div ref={pages.box} className="ws-pages" role="dialog" aria-modal="true" aria-label={t(at)}>
      <Pages pages={pages} hue={(id) => PARTS[numberOf(id)]!.hue} before={before} onBack={last}>{(id) => {
        const { View } = PARTS[numberOf(id)]!;
        const next = PARTS[numberOf(id) + 1]?.id;
        const ready = done.has(id);
        return (
          <Step whole ask={t(id)} most={46} progress={{ at: numberOf(id) + 1, of: PARTS.length, said: true }} onBack={last} skip={next ? { word: t('skip'), run: onEnd } : onAccount ? { word: t('last'), run: onEnd } : undefined}
            foot={next ? <Button arrow look={ready ? 'main' : 'soft'} onPress={() => go(next)}>{t('next')}</Button>
              : onAccount ? <Button arrow look={ready ? 'main' : 'soft'} onPress={onAccount}>{t('account')}</Button>
                : <Button arrow look={ready ? 'main' : 'soft'} onPress={onEnd}>{t('last')}</Button>}>
            <View done={ready} onDone={triedOf(id)} />
          </Step>
        );
      }}</Pages>
    </div>
  );
}
