import { useState } from 'react';
import { data, useMutation, useProblem, useSession } from '../../api';
import type { ReportReason, ReportTarget } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Block, Button, Chips, feel, Field, Text, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './lokal.css';

/** What can be wrong with what: nobody is asked whether a review is closed for good. */
const REASONS: Record<ReportTarget, readonly ReportReason[]> = {
  venue: ['wrong_info', 'closed_for_good', 'fake', 'offensive', 'illegal', 'other'],
  offer: ['wrong_info', 'alcohol', 'fake', 'offensive', 'illegal', 'other'],
  event: ['wrong_info', 'alcohol', 'fake', 'offensive', 'illegal', 'other'],
  story: ['alcohol', 'offensive', 'privacy', 'spam', 'fake', 'illegal', 'other'],
  review: ['offensive', 'fake', 'spam', 'privacy', 'illegal', 'other'],
  room_message: ['offensive', 'spam', 'privacy', 'illegal', 'other'],
  room_photo: ['offensive', 'privacy', 'illegal', 'other'],
  person: ['offensive', 'spam', 'fake', 'privacy', 'illegal', 'other'],
};

export default function Report({ params, close }: SheetProps<'report'>) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const signedIn = Boolean(useSession()?.me);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const send = useMutation('reports.create');
  const problem = useProblem(send.error, data.serverNow());
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Block tone="active" height={340} role="status" pad={24}>
        <Word heading={2} valign="middle">{t('thanks')}</Word>
        <Text>{w.legal.reported}</Text>
        <Button tone="flip" onPress={() => close()} >{w.buttons.close}</Button>
      </Block>
    );
  }
  const go = async () => {
    if (!reason) return;
    const answer = await send.run({
      ...params, reason, ...(message.trim() && { message: message.trim() }), ...(!signedIn && { email: email.trim() }),
    });
    if (answer.ok) {
      feel('zgoda');
      setDone(true);
    } else if (answer.error) feel('odmowa');
  };
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <Word heading={2} height={112} style={{ margin: '14px 76px 12px 14px' }}>{t('reportTitle')}</Word>
      <Chips label={t('reportTitle')} value={reason ? [reason] : []} onChange={(all) => setReason(all.at(-1) ?? null)} options={REASONS[params.target].map((id) => ({ id, name: w.reportReasons[id] }))} />
      {reason ? (
        <>
          <Area label={t('reportMore')} value={message} onChange={setMessage} max={TEXT.report} error={problem?.fields.message} />
          {signedIn ? null : <Field label={t('reportMail')} type="email" inputMode="email" autoComplete="email" value={email} onChange={setEmail} hint={t('reportMailHint')} error={problem?.fields.email} />}
          {problem && !Object.keys(problem.fields).length ? <Text kind="small" style={{ padding: '6px 16px' }}>{problem.title}. {problem.body}</Text> : null}
          <Button busy={send.busy} disabled={!signedIn && !email.trim()} onPress={() => void go()}>{t('reportSend')}</Button>
        </>
      ) : null}
    </div>
  );
}
