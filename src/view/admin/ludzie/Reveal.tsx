import { useState } from 'react';
import { useMutation, useProblem } from '../../api';
import { copyText } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Area, Button, Chips, say, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Group, Note } from '../parts';
import { copy } from './copy';
import './ludzie.css';
import { HoldWhen, Refused } from './shared';

const QUICK = ['quickWrote', 'quickReport', 'quickBooking'] as const;

/** The clear data lives in this sheet and nowhere else: closing it is enough to mask it again. */
export default function Reveal({ params: { personId, name } }: SheetProps<'person-reveal'>) {
  const t = useT(copy);
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const reveal = useMutation('admin.people.reveal');
  const problem = useProblem(reveal.error);
  const seen = reveal.data;
  const quick = QUICK.filter((key) => t(key) === reason);

  if (seen) {
    return (
      <div className="lu-form">
        <SheetHead title={seen.name} sub={<span className="k-select lu-mail">{seen.email}</span>} />
        <Note>{t('masked')}</Note>
        <Button icon="doc" onPress={() => void copyText(seen.email).then(() => say(t('copied')))}>{t('copyMail')}</Button>
      </div>
    );
  }
  return (
    <div className="lu-form">
      <SheetHead eyebrow={name} title={t('revealTitle')} />
      <Group title={t('why')}>
        <Chips label={t('why')} options={QUICK.map((id) => ({ id, name: t(id) }))} value={quick}
          onChange={(next) => { const last = next.at(-1); setReason(last ? t(last) : ''); setMissing(false); }} />
        <Area label={t('why')} value={reason} onChange={(text) => { setReason(text); setMissing(false); }} max={300} rows={2} hint={t('logged')} error={missing ? t('reasonNeeded') : problem?.fields['reason']} />
      </Group>
      <Refused error={reveal.error} />
      <HoldWhen label={t('revealLabel')} word={t('holdReveal')} sub={t('holdRevealTo')} busy={reveal.busy} ready={reason.trim() !== ''} onMissing={() => setMissing(true)} onDone={() => void reveal.run({ personId, reason: reason.trim() })} />
    </div>
  );
}
