/** An account in the middle of something else: e-mail, 6 digits, and only a new person says who they are. */
import { useEffect, useRef, useState } from 'react';
import { Button, feel, Problem, say, SheetHead, TextButton, Wait } from '../../kit';
import { useT } from '../../i18n/core';
import { worlds } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Consents } from './Consents';
import { copy, reasons } from './copy';
import { CodeFields, MailField, SentTo, useEntry } from './entry';
import { steps } from './start/copy';
import { Ways } from './Ways';
import './wejscie.css';

export default function SignIn({ params, close }: SheetProps<'sign-in'>) {
  const t = useT(copy);
  const s = useT(steps);
  const why = useT(reasons);
  const by = useEntry();
  const { entry, session, me } = by;
  const [verified, setVerified] = useState(false);

  // Known to us already: back to what the person was doing, at once.
  const done = useRef(false);
  const finish = (name?: string) => {
    if (done.current) return;
    done.current = true;
    if (name) say(t('welcome', { name }), { at: 'top' });
    close(true);
  };
  const ready = Boolean(me?.termsAccepted);
  useEffect(() => {
    if (!ready || done.current) return;
    feel('zgoda');
    done.current = true;
    close(true);
  }, [ready, close]);

  if (me && session.data && !me.termsAccepted) return <Consents session={session.data} onDone={finish} />;
  if (verified || me)
    return (
      <div className="we">
        {session.status === 'error' || (session.status === 'ready' && session.error && !me) ? <Problem height={300} onAgain={session.refetch}>{t('why')}</Problem> : <Wait blocks={[1, 1, 1]} height={260} />}
      </div>
    );

  if (entry.step === 'email') {
    return (
      <form className="we" noValidate onSubmit={(event) => { event.preventDefault(); void by.send(); }}>
        <SheetHead title={why(params.reason)} sub={t('why')} />
        <MailField by={by} sample={s('mailSample')} room="124px" most={64} focus="sheet" />
        <Button onPress={() => void by.send()} busy={entry.busy === 'send'}>{t('send')}</Button>
        <Ways ways={by.ways} onIn={() => setVerified(true)} />
        <div className="we-last">
          <TextButton onPress={() => close()}>{t('later')}</TextButton>
          {params.reason === 'venue' || params.reason === 'panel' ? null : <p>{t('bizAsk')} <TextButton onPress={() => { close(); void worlds.enter('biz'); }}>{t('bizGo')}</TextButton></p>}
        </div>
      </form>
    );
  }
  return (
    <div className="we">
      <SheetHead title={t('sixDigits')} sub={<SentTo by={by} />} />
      <CodeFields by={by} onIn={() => setVerified(true)} />
    </div>
  );
}
