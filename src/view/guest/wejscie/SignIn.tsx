/** An account in the middle of something else: e-mail, 6 digits, and only a new person says who they are. */
import { useEffect, useRef, useState } from 'react';
import { isApiError, useCountdown, useProblem, useQuery, useSignIn } from '../../api';
import { Block, Button, Digits, feel, Field, Problem, say, Text, TextButton, Wait, Word } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { Consents } from './Consents';
import { copy, reasons } from './copy';
import './wejscie.css';

/** Only what is surely not an address; the rest is decided by the letter that arrives. */
const looksRight = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email);

export default function SignIn({ params, close }: SheetProps<'sign-in'>) {
  const t = useT(copy);
  const why = useT(reasons);
  const f = useFormat();
  const locale = useLocale();
  const entry = useSignIn(locale);
  const session = useQuery('session.get');
  const problem = useProblem(entry.error);
  const [email, setEmail] = useState(entry.email);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const left = useCountdown(entry.resendAt);
  const me = session.data?.me;

  // Known to us already: back to what the person was doing, at once.
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    close(true);
  };
  const ready = Boolean(me?.termsAccepted);
  useEffect(() => {
    if (!ready || done.current) return;
    feel('zgoda');
    done.current = true;
    close(true);
  }, [ready, close]);

  const send = async () => {
    const clean = email.trim().toLowerCase();
    if (!looksRight(clean)) return setWrong(t('emailWrong'));
    setWrong(null);
    setCode('');
    if (await entry.send(clean)) feel('klocek');
  };
  const again = async () => {
    setCode('');
    if (await entry.send()) say(t('resent'), { at: 'top' });
  };
  const verify = async (digits: string) => {
    if (await entry.verify(digits)) {
      feel('zatrzask');
      setVerified(true);
    } else setCode('');
  };

  if (me && session.data && !me.termsAccepted) return <Consents session={session.data} onDone={finish} />;
  if (verified || me)
    return (
      <div className="w" style={{ paddingTop: 72 }}>
        {session.status === 'error' || (session.status === 'ready' && session.error && !me) ? <Problem height={300} onAgain={session.refetch}>{t('why')}</Problem> : <Wait blocks={[1, 1, 1]} height={260} />}
      </div>
    );

  if (entry.step === 'email') {
    const refused = entry.error ? problem?.fields.email ?? (problem ? `${problem.title}. ${problem.body}` : null) : null;
    return (
      <form className="w" noValidate onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <div className="w-head"><Word heading={2} height={118} valign="middle">{why(params.reason)}</Word></div>
        <Text className="w-line">{t('why')}</Text>
        <Field label={t('email')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" value={email} data-autofocus=""
          onChange={(value) => { setEmail(value); setWrong(null); }} error={wrong ?? refused ?? undefined} />
        <Button onPress={() => void send()} busy={entry.busy === 'send'}>{t('send')}</Button>
      </form>
    );
  }
  const refused = !entry.error || code ? null
    : isApiError(entry.error, 'expired') ? t('codeOld')
      : isApiError(entry.error, 'invalid') ? t('codeWrong') : problem ? `${problem.title}. ${problem.body}` : null;
  return (
    <div className="w">
      <div className="w-head"><Word heading={2} height={96} valign="middle">{t('sixDigits')}</Word></div>
      <Text as="div" kind="small" className="w-line">{t('sentTo', { email: entry.email })} <TextButton onPress={() => { setCode(''); entry.change(); }}>{t('change')}</TextButton></Text>
      <Digits label={t('codeLabel')} value={code} onChange={setCode} onDone={(digits) => void verify(digits)} busy={entry.busy === 'verify'} error={refused ?? undefined} autoFocus />
      {entry.shownCode ? (
        <Block tone="open" height={84} pad="12px 20px" onPress={() => { const shown = entry.shownCode; if (!shown || entry.busy) return; setCode(shown); void verify(shown); }}>
          <Text as="div" kind="small" className="w-code k-mid"><span>{t('demoCode', { code: entry.shownCode.replace(/(\d{3})(\d{3})/, '$1\u00a0$2') })}</span><b>{t('demoUse')}</b></Text>
        </Block>
      ) : null}
      <Button tone="block" size="small" onPress={() => void again()} busy={entry.busy === 'send'} disabled={left > 0}>{left > 0 ? t('resendIn', { time: f.countdown(left) }) : t('resend')}</Button>
    </div>
  );
}
