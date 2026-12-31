import { useState } from 'react';
import { data, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { Id, ReportReason, ReportTarget, SocialTarget } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Button, feel, Field, Icon, PinShape, SheetHead, Text } from '../../kit';
import { copy } from './copy';
import './lokal.css';

/** What can be wrong with what: nobody is asked whether a review is closed for good. */
const REASONS: Record<ReportTarget | SocialTarget, readonly ReportReason[]> = {
  venue: ['wrong_info', 'closed_for_good', 'coupon_refused', 'wrong_photos', 'fake', 'offensive', 'illegal', 'other'],
  offer: ['wrong_info', 'alcohol', 'fake', 'offensive', 'illegal', 'other'],
  event: ['wrong_info', 'alcohol', 'fake', 'offensive', 'illegal', 'other'],
  story: ['alcohol', 'offensive', 'privacy', 'spam', 'fake', 'illegal', 'other'],
  review: ['offensive', 'fake', 'spam', 'privacy', 'illegal', 'other'],
  room_message: ['offensive', 'spam', 'privacy', 'illegal', 'other'],
  room_photo: ['offensive', 'privacy', 'illegal', 'other'],
  person: ['offensive', 'spam', 'fake', 'privacy', 'illegal', 'other'],
  moment: ['offensive', 'privacy', 'spam', 'illegal', 'other'],
  capsule_thing: ['offensive', 'privacy', 'illegal', 'other'],
  group: ['offensive', 'spam', 'fake', 'illegal', 'other'],
  venue_letter: ['offensive', 'spam', 'privacy', 'illegal', 'other'],
};

const COUPONS = 3;

export default function Report({ params, close }: { params: { target: ReportTarget | SocialTarget; targetId: Id; reason?: ReportReason }; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const signedIn = Boolean(useSession()?.me);
  const [reason, setReason] = useState<ReportReason | null>(params.reason ?? null);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const send = useMutation('reports.create');
  const problem = useProblem(send.error, data.serverNow());
  const [done, setDone] = useState(false);
  // „Kupon nie został uznany”: a person can check it only with the coupon in hand. The newest one is taken until another is chosen.
  const refused = reason === 'coupon_refused' && params.target === 'venue';
  const coupons = (useQuery('coupons.mine', {}, { enabled: refused && signedIn }).data?.items ?? []).filter((one) => one.venue.id === params.targetId).slice(0, COUPONS);
  const [picked, setPicked] = useState<Id | null>(null);
  const claimId = refused ? (coupons.find((one) => one.id === picked) ?? coupons[0])?.id : undefined;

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
      target: params.target, targetId: params.targetId, reason, ...(message.trim() && { message: message.trim() }), ...(!signedIn && { email: email.trim() }), ...(claimId && { claimId }),
    });
    if (answer.ok) {
      feel('zgoda');
      setDone(true);
    } else if (answer.error) feel('odmowa');
  };
  // Somebody who came to correct or to remove has said why already: only the words are left.
  const known = params.reason === 'wrong_info' || params.reason === 'take_down' ? params.reason : null;
  const title = known ? t(known === 'take_down' ? 'listRemove' : 'listFix') : t(params.target === 'venue' ? 'reportVenue' : params.target === 'review' ? 'reportReview' : 'reportTitle');
  return (
    <div className="l-sheet">
      <SheetHead title={title} sub={w.legal.reported} />
      {known ? null : <div className="l-reasons" role="radiogroup" aria-label={title}>
        {REASONS[params.target].map((id) => (
          <button key={id} type="button" role="radio" data-press="" aria-checked={reason === id} onClick={() => { feel('wybor'); setReason(id); }}><PinShape size={22} /><span>{w.reportReasons[id]}</span></button>
        ))}
      </div>}
      {reason ? (
        <div className="l-own-more k-quick">
          {coupons.length ? (
            <div className="l-reasons" role="radiogroup" aria-label={t('reportCoupon')}>
              <h3>{t('reportCoupon')}</h3>
              {coupons.map((one) => (
                <button key={one.id} type="button" role="radio" data-press="" aria-checked={claimId === one.id} onClick={() => { feel('wybor'); setPicked(one.id); }}><PinShape size={22} /><span>{f.pick(one.title)}<small>{f.moment(one.createdAt, { now: data.serverNow() })}</small></span></button>
              ))}
            </div>
          ) : null}
          <Area label={t(known === 'wrong_info' ? 'listWhat' : known ? 'listWhy' : 'reportMore')} value={message} onChange={setMessage} max={TEXT.report} rows={2} error={problem?.fields.message} />
          {signedIn ? null : <Field label={t('reportMail')} type="email" inputMode="email" autoComplete="email" value={email} onChange={setEmail} hint={t('reportMailHint')} error={problem?.fields.email} />}
          {problem && !Object.keys(problem.fields).length ? <Text kind="small">{problem.title}. {problem.body}</Text> : null}
        </div>
      ) : null}
      <Button busy={send.busy} disabled={!reason || (!signedIn && !email.trim())} onPress={() => void go()}>{t('reportSend')}</Button>
    </div>
  );
}
