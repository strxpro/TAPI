import { useEffect, useState } from 'react';
import { useT } from '../../i18n/core';
import { Block, Line, Stack, Text, Word, type Tone } from '../../kit';
import { sheets } from '../../shell/app';
import { copy } from './copy';
import type { Reason } from './reasons';
import type { DecisionReason } from '../../api/contract';
import './queue.css';

/** A reason and the sentence that goes with it. */
export interface Said {
  reason: DecisionReason;
  text: string;
}

/**
 * One block comes apart into three: the usual reasons, each with the sentence the other side will read.
 * The chosen one takes the room of the rest until the server has answered.
 */
export function Why({ reasons, tone, title, send, busy, onPick, onBack }: { reasons: readonly Reason[]; tone: Tone; title: string; send: string; busy: boolean; onPick(said: Said): void; onBack(): void }) {
  const t = useT(copy);
  const [apart, setApart] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setApart(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => void (busy || setPicked(null)), [busy]);
  const own = async () => {
    const text = await sheets.ask('admin-words', { title, send });
    if (!text) return;
    setPicked('own');
    onPick({ reason: 'other', text });
  };
  const share = (id: string, i: number) => (busy && picked ? (picked === id ? 3 : 0.5) : apart || i === 0 ? 1 : 0.02);
  return (
    <Stack>
      {reasons.map(({ reason, word, text }, i) => (
        <Block
          key={word}
          tone={tone}
          grow={share(word, i)}
          disabled={busy}
          pad="16px 22px 18px"
          label={`${t(word)}. ${t(text)}`}
          onPress={() => {
            setPicked(word);
            onPick({ reason, text: t(text) });
          }}
        >
          <Word valign="middle" lines={1} maxSize={92} style={{ marginBottom: 8 }}>{t(word)}</Word>
          <Text kind="note" className="aq-said">{t(text)}</Text>
        </Block>
      ))}
      <Line height={72}>
        <Block tone="block" grow={1} disabled={busy} pad="14px 18px" onPress={onBack}><Word align="middle" valign="middle" max={110}>{t('back')}</Word></Block>
        <Block tone="block" grow={1.7} disabled={busy} pad="14px 18px" onPress={() => void own()}><Word align="middle" valign="middle" max={110}>{t('ownWords')}</Word></Block>
      </Line>
    </Stack>
  );
}
