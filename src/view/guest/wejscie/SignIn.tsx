/** An account in the middle of something else: e-mail, 6 digits, and only a new person says who they are. */
import { useEffect, useRef, useState } from 'react';
import { Button, feel, Problem, say, SheetHead, TextButton } from '../../kit';
import { useT } from '../../i18n/core';
import { worlds } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { meetNew } from './after';
import { Consents } from './Consents';
import { copy, reasons } from './copy';
import { CodeFields, MailField, SentTo, useEntry } from './entry';
import { Ways } from './Ways';
import './wejscie.css';

export default function SignIn({ params, close }: SheetProps<'sign-in'>) {
  const t = useT(copy);
  const why = useT(reasons);
  const by = useEntry();
  const { entry, session, me } = by;
  const [verified, setVerified] = useState(false);

  // Known to us already: back to what the person was doing, at once.
  const done = useRef(false);
  const finish = (name?: string) => {
    if (done.current) return;
    done.current = true;
    if (name && params.reason === 'new') return meetNew(close);
    if (name) say(t('welcome', { name }));
    close(true);
  };
  const ready = Boolean(me?.termsAccepted);
  /** The page with the name says itself when it is done. */
  const asked = useRef(false);
  useEffect(() => {
    if (!ready || done.current || asked.current) return;
    feel('zgoda');
    done.current = true;
    close(true);
  }, [ready, close]);

  if (me && session.data && (asked.current || !me.termsAccepted)) {
    asked.current = true;
    return <Consents session={session.data} onDone={finish} />;
  }
  // Between „this is you” and what comes next the sheet stays as it was: never an empty one.
  const inside = verified || me !== null;
  if (inside && (session.status === 'error' || (session.status === 'ready' && session.error && !me)))
    return <div className="we"><Problem height={300} onAgain={session.refetch}>{t('why')}</Problem></div>;

  if (entry.step === 'email') {
    return (
      <form className="we" noValidate inert={inside} onSubmit={(event) => { event.preventDefault(); void by.send(); }}>
        <SheetHead title={why(params.reason)} sub={t('why')} />
        <MailField by={by} focus="sheet" />
        <Button onPress={() => void by.send()} busy={entry.busy === 'send' || inside}>{t('send')}</Button>
        <Ways ways={by.ways} onIn={() => setVerified(true)} />
        <div className="we-last">
          <TextButton onPress={() => close()}>{t('later')}</TextButton>
          {params.reason === 'venue' || params.reason === 'panel' ? null : <p>{t('bizAsk')} <TextButton onPress={() => { close(); void worlds.enter('biz'); }}>{t('bizGo')}</TextButton></p>}
        </div>
      </form>
    );
  }
  return (
    <div className="we" inert={inside}>
      <SheetHead title={t('sixDigits')} sub={<SentTo by={by} />} />
      <CodeFields by={by} onIn={() => setVerified(true)} />
    </div>
  );
}
