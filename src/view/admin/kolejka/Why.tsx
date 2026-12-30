import { useEffect, useState } from 'react';
import type { DecisionReason } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Block, Icon, Text, TextButton, Word } from '../../kit';
import { sheets } from '../../shell/app';
import { copy } from './copy';
import type { Reason } from './reasons';
import './queue.css';

/** A reason and the sentence that goes with it. */
export interface Said {
  reason: DecisionReason;
  text: string;
}

/** The usual reasons, each with the sentence the other side will read. One tap sends it. */
export function Why({ reasons, title, about, send, busy, onPick, onBack }: { reasons: readonly Reason[]; /** The verb that is being explained. */ title: string; about?: string; send: string; busy: boolean; onPick(said: Said): void; onBack?: () => void }) {
  const t = useT(copy);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => void (busy || setPicked(null)), [busy]);
  const own = async () => {
    const text = await sheets.ask('admin-words', { title, send });
    if (!text) return;
    setPicked('own');
    onPick({ reason: 'other', text });
  };
  const state = (word: string) => (busy ? (picked === word ? 'k-breathe' : 'aq-other') : '');
  return (
    <>
      <div className="aq-why-head">
        <div>
          <p className="k-eyebrow">{about ? `${title} · ${about}` : title}</p>
          <Word heading={2}>{t('whyTitle')}</Word>
        </div>
        {onBack ? <TextButton onPress={onBack} disabled={busy}>{t('back')}</TextButton> : null}
      </div>
      {reasons.map(({ reason, word, text }, i) => (
        <div key={word} className="k-rise" style={{ '--turn': i } as React.CSSProperties}>
          <Block className={state(word)} disabled={busy && picked !== word} label={`${t(word)}. ${t(text)}`}
            onPress={() => {
              if (busy) return;
              setPicked(word);
              onPick({ reason, text: t(text) });
            }}>
            <Text kind="row">{t(word)}</Text>
            <Text kind="note" className="aq-said">{t(text)}</Text>
          </Block>
        </div>
      ))}
      <div className="k-rise" style={{ '--turn': reasons.length } as React.CSSProperties}>
        <Block className={state('own')} disabled={busy} onPress={() => void own()}>
          <div className="aq-own"><Icon name="edit" size={18} /><Text kind="row">{t('ownWords')}</Text></div>
        </Block>
      </div>
    </>
  );
}
