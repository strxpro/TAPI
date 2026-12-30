import { useState } from 'react';
import { useMutation, useProblem } from '../../api';
import type { DecisionReason } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Area, Block, Chips, say, Text, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { HoldWhen, Refused, useWords } from './shared';

/** The reasons that can be about a person; the rest of the list is about venues. */
const REASONS: readonly DecisionReason[] = ['spam', 'offensive', 'fake', 'privacy', 'terms', 'illegal', 'other'];

export default function Blocking({ params: { personId, name }, close }: SheetProps<'person-block'>) {
  const t = useT(copy);
  const words = useWords();
  const [reason, setReason] = useState<DecisionReason | null>(null);
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const block = useMutation('admin.people.block', { onSuccess: () => { say(t('blockedDone')); close(true); } });
  const problem = useProblem(block.error);
  return (
    <>
      <Block tone="no" height={170}>
        <Word heading={2} valign="middle" style={{ marginRight: 54, marginBottom: 8 }}>{t('blockTitle')}</Word>
        <Text kind="body">{name}</Text>
      </Block>
      <Chips label={t('reason')} options={REASONS.map((id) => ({ id, name: words.decisionReasons[id] }))} value={reason ? [reason] : []} onChange={(next) => setReason(next.at(-1) ?? null)} />
      {tried && !reason ? <Text kind="small" style={{ padding: '4px 16px' }}>{t('pickReason')}</Text> : null}
      <Area label={t('sentence')} value={text} onChange={setText} max={300} rows={2} error={tried && !text.trim() ? t('reasonNeeded') : problem?.fields['text']} />
      {reason && text.trim() ? (
        <Block tone="card" grow={0} pad="16px 20px">
          <Text kind="note">{t('theySee')}</Text>
          <Text kind="body">{words.errors.not_allowed.blocked.title}</Text>
          <Text kind="small">{words.decisionReasons[reason]}. {text.trim()}</Text>
        </Block>
      ) : null}
      <Text kind="small" style={{ padding: '4px 16px' }}>{t('blockEffect')}</Text>
      <Refused error={block.error} />
      <HoldWhen label={t('blockLabel')} height={140} busy={block.busy} ready={reason !== null && text.trim() !== ''} onMissing={() => setTried(true)} onDone={() => reason && void block.run({ personId, reason, text: text.trim() })}>
        <Word valign="middle" style={{ marginBottom: 6 }}>{t('holdReveal')}</Word>
        <Text>{t('holdBlock')}</Text>
      </HoldWhen>
    </>
  );
}
