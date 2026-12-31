/** An account in the middle of something else: e-mail, 6 digits, and only a new person says who they are. */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

const Rejestracja = lazy(() => import('../rejestracja/Rejestracja'));
/** A new person leaves the sheet for the whole screen; the app opens again under the last word, with the thing they came for. */
function Join({ onDone, onLeave }: { onDone(): void; onLeave(): void }) {
  const mark = useRef<HTMLDivElement>(null);
  useEffect(() => { mark.current?.closest('.sheet-room')?.setAttribute('data-joined', ''); }, []);
  return (
    <div ref={mark} className="we">
      {createPortal(<div className="we-join"><Suspense fallback={<Wait blocks={[1, 1, 1]} height={260} />}><Rejestracja onDone={onDone} onLeave={onLeave} /></Suspense></div>, document.querySelector('.frame') ?? document.body)}
    </div>
  );
}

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
  /** New: more than the terms is missing. For a desk the name is enough, the questions are for guests. */
  const [joining, setJoining] = useState(false);
  const desk = params.reason === 'venue' || params.reason === 'panel';
  useEffect(() => { if (me && !me.termsAccepted && !me.birthYear && !desk) setJoining(true); }, [me, desk]);
  const ready = Boolean(me?.termsAccepted) && !joining;
  useEffect(() => {
    if (!ready || done.current) return;
    feel('zgoda');
    done.current = true;
    close(true);
  }, [ready, close]);

  if (joining) return <Join onDone={() => finish()} onLeave={() => close()} />;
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
          {desk ? null : <p>{t('bizAsk')} <TextButton onPress={() => { close(); void worlds.enter('biz'); }}>{t('bizGo')}</TextButton></p>}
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
