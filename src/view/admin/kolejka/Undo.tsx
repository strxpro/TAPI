import { useEffect, useRef } from 'react';
import { data } from '../../api';
import type { Iso } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { barwa } from '../../theme';
import { copy } from './copy';

/** The server's last second is not promised to anybody: a tap needs a moment to get there. */
const SPARE_MS = 500;

/** What was done and the way back. The light runs out together with the time. */
export function Undo({ hue, until, text, busy, onUndo, onEnd }: { /** Of the card that has gone. */ hue: number; until: Iso; text: string; busy: boolean; onUndo(): void; onEnd(): void }) {
  const t = useT(copy);
  const bar = useRef<HTMLDivElement>(null);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (busy) return;
    const left = Math.max(0, Date.parse(until) - data.serverNow() - SPARE_MS);
    const run = bar.current?.animate([{ transform: `scaleX(${Math.min(1, left / 7500)})` }, { transform: 'scaleX(0)' }], { duration: left, fill: 'both' });
    const timer = setTimeout(() => end.current(), left);
    return () => {
      clearTimeout(timer);
      run?.pause();
    };
  }, [until, busy]);
  return (
    <div className="aq-undo" {...barwa(hue)}>
      <div ref={bar} className="aq-undo-left" />
      <button
        type="button"
        data-press=""
        disabled={busy}
        onClick={() => {
          feel('cofnij');
          onUndo();
        }}
      >
        <Icon name="check" size={18} weight={2.4} />
        <span role="status">{text}</span>
        <b><Icon name="undo" size={16} weight={2.2} />{t('undo')}</b>
      </button>
    </div>
  );
}
