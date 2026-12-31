/** The note folds in three and flies into the window of the place. A touch at any moment jumps to the end. */
import { useEffect, useRef, useState } from 'react';
import type { VenueDetail } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, Okno, PinShape, TextButton } from '../../kit';
import { calm, lerp, onDraw, smooth, Spring, SPRINGS } from '../../motion';
import { letterCopy } from './letter-copy';

/** On a small phone the words and the button matter more than the picture. */
const sizeNow = (): number => (window.innerHeight < 700 ? 104 : 156);
/** What is left of the folded note when it goes in, and how high it swings on the way. */
const SMALL = 0.2;
const SWING = 46;

export function LetterFly({ venue, text, width, toAll, onAgain, onDone }: { venue: VenueDetail; text: string; width: number; toAll: boolean; onAgain(): void; onDone(): void }) {
  const t = useT(letterCopy);
  const [landed, setLanded] = useState(calm);
  const [size] = useState(sizeNow);
  const box = useRef<HTMLDivElement>(null);
  const skip = useRef<() => void>(() => {});
  useEffect(() => {
    const room = box.current;
    const note = room?.querySelector<HTMLElement>('.l-fold');
    const pin = room?.querySelector<HTMLElement>('.l-fly-window');
    if (!room || !note || !pin || calm()) return feel(toAll ? 'stempel' : 'poszlo');
    const [top, low] = [note.querySelector<HTMLElement>('[data-fold=top]'), note.querySelector<HTMLElement>('[data-fold=low]')];
    const up = new Spring(0, SPRINGS.regrow);
    const down = new Spring(0, SPRINGS.regrow);
    const fly = new Spring(0, SPRINGS.page);
    const hit = new Spring(1, SPRINGS.edge);
    const from = note.getBoundingClientRect();
    const to = pin.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    // The middle of the round part of the pin, not its tip.
    const dy = to.top + to.height * 0.42 - (from.top + from.height / 2);
    let step = 0;
    const next = (at: number, run: () => void) => {
      if (step !== at) return;
      step = at + 1;
      run();
    };
    const off = onDraw(() => {
      if (low) low.style.transform = `rotateX(${(up.p * 179).toFixed(1)}deg)`;
      if (top) top.style.transform = `rotateX(${(-down.p * 179).toFixed(1)}deg)`;
      // The back of the paper is clean.
      if (low) low.toggleAttribute('data-back', up.p > 0.5);
      if (top) top.toggleAttribute('data-back', down.p > 0.5);
      const p = fly.p;
      note.style.transform = `translate(${(dx * p + Math.sin(p * Math.PI) * SWING).toFixed(1)}px, ${(dy * p).toFixed(1)}px) scale(${lerp(1, SMALL, p).toFixed(3)}) rotate(${(-Math.sin(p * Math.PI) * 16).toFixed(1)}deg)`;
      note.style.opacity = String(1 - smooth(p, 0.86, 0.99));
      pin.style.transform = `scale(${hit.p.toFixed(3)})`;
      if (up.p > 0.8) next(1, () => { feel('zatrzask'); down.to(1); });
      if (down.p > 0.86) next(2, () => { feel(toAll ? 'stempel' : 'poszlo'); hit.to(1.1); fly.to(1); });
      if (p > 0.92) next(3, () => { hit.to(1).kick(-3.2); setLanded(true); });
    });
    next(0, () => { feel('klocek'); up.to(1); });
    skip.current = () => {
      step = 4;
      up.set(1);
      down.set(1);
      fly.set(1);
      hit.set(1);
      setLanded(true);
    };
    return () => {
      off();
      for (const spring of [up, down, fly, hit]) spring.stop();
    };
  }, [toAll]);

  return (
    <div ref={box} className="l-sheet l-fly" data-landed={landed || undefined} data-low={size < 150 || undefined} onPointerDown={() => landed || skip.current()}>
      <span className="l-fly-window"><Okno photo={venue.cover} kind={venue.kind} size={size} /></span>
      {landed ? (
        <div className="l-fly-end" role="status">
          <h1>{t(toAll ? 'live' : 'gone')}</h1>
          <p>{toAll ? t('liveText') : t('goneText', { venue: venue.name })}</p>
        </div>
      ) : null}
      {calm() ? null : (
        <div className="l-fold" style={{ width: Math.min(width, 320) }} aria-hidden="true">
          {(['top', 'mid', 'low'] as const).map((part, i) => <span key={part} data-fold={part}><b style={{ top: `${-i * 100}%` }}>{text}</b>{part === 'top' ? <i><PinShape size={30} /></i> : null}</span>)}
        </div>
      )}
      <div className="l-fly-foot sheet-foot">{landed ? <><Button onPress={onDone}>{t('done')}</Button>{toAll ? null : <TextButton onPress={onAgain}>{t('again')}</TextButton>}</> : null}</div>
    </div>
  );
}
