import { useState } from 'react';
import { useMutation, useProblem } from '../../api';
import { copyText } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Area, Block, Button, Chips, Pair, say, Text, toneFor, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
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
      <>
        <Block tone={toneFor(personId)} height={250}>
          <Word heading={2} valign="middle" style={{ marginRight: 54, marginBottom: 8 }}>{seen.name}</Word>
          <Text className="k-select">{seen.email}</Text>
        </Block>
        <Text kind="small" style={{ padding: '8px 16px' }}>{t('masked')}</Text>
        <Button onPress={() => void copyText(seen.email).then(() => say(t('copied')))}>{t('copyMail')}</Button>
      </>
    );
  }
  return (
    <>
      <Block tone={toneFor(personId)} height={190}>
        <Word heading={2} valign="middle" style={{ marginRight: 54, marginBottom: 8 }}>{t('revealTitle')}</Word>
        <Pair kind="body"><span>{name}</span></Pair>
      </Block>
      <Chips label={t('why')} options={QUICK.map((id) => ({ id, name: t(id) }))} value={quick}
        onChange={(next) => { const last = next.at(-1); setReason(last ? t(last) : ''); setMissing(false); }} />
      <Area label={t('why')} value={reason} onChange={(text) => { setReason(text); setMissing(false); }} max={300} rows={2} hint={t('logged')} error={missing ? t('reasonNeeded') : problem?.fields['reason']} />
      <Refused error={reveal.error} />
      <HoldWhen label={t('revealLabel')} height={150} busy={reveal.busy} ready={reason.trim() !== ''} onMissing={() => setMissing(true)} onDone={() => void reveal.run({ personId, reason: reason.trim() })}>
        <Word valign="middle" style={{ marginBottom: 6 }}>{t('holdReveal')}</Word>
        <Text>{t('holdRevealTo')}</Text>
      </HoldWhen>
    </>
  );
}
