import { useState } from 'react';
import { data, useMutation, useProblem, useSession } from '../../api';
import type { ReportReason, ReportTarget } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Button, feel, Field, Icon, PinShape, SheetHead, Text } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './lokal.css';

/** What can be wrong with what: nobody is asked whether a review is closed for good. */
const REASONS: Record<ReportTarget, readonly ReportReason[]> = {
  venue: ['wrong_info', 'closed_for_good', 'coupon_refused', 'wrong_photos', 'fake', 'offensive', 'illegal', 'other'],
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
      <div className="l-thanks" role="status">
        <span className="k-pop"><Icon name="check" size={26} weight={2.4} /></span>
        <h2>{t('thanks')}</h2>
        <Text align="middle">{w.legal.reported}</Text>
        <Button onPress={() => close()}>{w.buttons.close}</Button>
      </div>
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
  const title = t(params.target === 'venue' ? 'reportVenue' : params.target === 'review' ? 'reportReview' : 'reportTitle');
  return (
    <div className="l-sheet">
      <SheetHead title={title} sub={w.legal.reported} />
      <div className="l-reasons" role="radiogroup" aria-label={title}>
        {REASONS[params.target].map((id) => (
          <button key={id} type="button" role="radio" data-press="" aria-checked={reason === id} onClick={() => { feel('wybor'); setReason(id); }}><PinShape size={22} /><span>{w.reportReasons[id]}</span></button>
        ))}
      </div>
      {reason ? (
        <div className="l-own-more k-quick">
          <Area label={t('reportMore')} value={message} onChange={setMessage} max={TEXT.report} rows={2} error={problem?.fields.message} />
          {signedIn ? null : <Field label={t('reportMail')} type="email" inputMode="email" autoComplete="email" value={email} onChange={setEmail} hint={t('reportMailHint')} error={problem?.fields.email} />}
          {problem && !Object.keys(problem.fields).length ? <Text kind="small">{problem.title}. {problem.body}</Text> : null}
        </div>
      ) : null}
      <Button busy={send.busy} disabled={!reason || (!signedIn && !email.trim())} onPress={() => void go()}>{t('reportSend')}</Button>
    </div>
  );
}
