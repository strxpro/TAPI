import { useState } from 'react';
import { useMutation, useProblem } from '../../api';
import type { DecisionReason } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Area, Chips, say, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Group, Note, Seen } from '../parts';
import { copy } from './copy';
import './ludzie.css';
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
    <div className="lu-form">
      <SheetHead eyebrow={name} title={t('blockTitle')} sub={t('blockEffect')} />
      <Group title={t('reason')}>
        <Chips label={t('reason')} options={REASONS.map((id) => ({ id, name: words.decisionReasons[id] }))} value={reason ? [reason] : []} onChange={(next) => setReason(next.at(-1) ?? null)} />
        {tried && !reason ? <Note alert>{t('pickReason')}</Note> : null}
        <Area label={t('sentence')} value={text} onChange={setText} max={300} rows={2} error={tried && !text.trim() ? t('reasonNeeded') : problem?.fields['text']} />
      </Group>
      {reason && text.trim() ? <Seen title={t('theySee')} icon="lock" name={words.errors.not_allowed.blocked.title}>{words.decisionReasons[reason]}. {text.trim()}</Seen> : null}
      <Refused error={block.error} />
      <HoldWhen label={t('blockLabel')} word={t('holdReveal')} sub={t('holdBlock')} busy={block.busy} ready={reason !== null && text.trim() !== ''} onMissing={() => setTried(true)} onDone={() => reason && void block.run({ personId, reason, text: text.trim() })} />
    </div>
  );
}
