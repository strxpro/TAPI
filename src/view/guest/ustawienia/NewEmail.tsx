/** Another address of the account: the address, then the six digits that arrive there. */
import { useState } from 'react';
import { isApiError, useCountdown, useNewEmail, useProblem } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Digits, feel, Field, say, SheetHead, TextButton } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';

const looksRight = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email);

export default function NewEmail({ close }: SheetProps<'new-email'>) {
  const t = useT(copy);
  const f = useFormat();
  const steps = useNewEmail(useLocale());
  const [email, setEmail] = useState('');
  const [bad, setBad] = useState(false);
  const [code, setCode] = useState('');
  const left = useCountdown(steps.resendAt);
  const problem = useProblem(steps.error);
  const why = isApiError(steps.error, 'conflict') ? t('emailTaken') : isApiError(steps.error, 'expired') ? t('emailOld') : isApiError(steps.error, 'invalid') ? t(steps.step === 'code' ? 'emailWrong' : 'emailBad') : problem ? `${problem.title}. ${problem.body}` : undefined;

  const send = async () => {
    const clean = email.trim();
    if (!looksRight(clean)) { setBad(true); return feel('odmowa'); }
    feel((await steps.send(clean)) ? 'zgoda' : 'odmowa');
  };
  const verify = async (digits: string) => {
    const now = await steps.verify(digits);
    if (now === null) { setCode(''); return feel('odmowa'); }
    feel('zgoda');
    say(t('emailDone', { email: now }));
    close();
  };
  if (steps.step === 'email') {
    return (
      <form className="me-form" noValidate onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <SheetHead title={t('emailNew')} sub={t('emailText')} />
        <Field label={t('emailField')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="send" autoFocus value={email} onChange={(next) => { setEmail(next); setBad(false); }} error={bad ? t('emailBad') : why} />
        <Button busy={steps.busy === 'send'} onPress={() => void send()}>{t('emailSend')}</Button>
      </form>
    );
  }
  return (
    <div className="me-form">
      <SheetHead title={t('emailCode')} sub={<>{t('emailSent', { email: steps.email })} <TextButton onPress={() => { setCode(''); steps.change(); }}>{t('emailOther')}</TextButton></>} />
      <Digits label={t('emailCode')} value={code} onChange={setCode} onDone={(digits) => void verify(digits)} busy={steps.busy === 'verify'} error={why} autoFocus />
      {steps.shownCode ? <Button size="small" look="soft" onPress={() => { const shown = steps.shownCode; if (shown && !steps.busy) { setCode(shown); void verify(shown); } }}>{`${t('emailShown', { code: steps.shownCode })}. ${t('emailUse')}`}</Button> : null}
      <Button size="small" look="quiet" busy={steps.busy === 'send'} disabled={left > 0} onPress={() => void steps.send()}>{left > 0 ? t('emailAgainIn', { time: f.countdown(left) }) : t('emailAgain')}</Button>
    </div>
  );
}
