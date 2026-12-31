import { useEffect, useRef, useState } from 'react';
import { useProblem, useQuery } from '../../api';
import { Problem, SheetHead, Wait } from '../../kit';
import { useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { Consents } from './Consents';
import { copy } from './copy';
import { Join } from './Join';
import './wejscie.css';

/** Signed in, but the terms are new since the last visit, or the registration was never finished. */
export default function Terms({ close }: SheetProps<'terms'>) {
  const t = useT(copy);
  const session = useQuery('session.get');
  const problem = useProblem(session.error);
  const me = session.data?.me;
  const done = useRef(false);
  const accepted = Boolean(me?.termsAccepted);
  const [joining, setJoining] = useState(false);
  useEffect(() => {
    if (!accepted || joining || done.current) return;
    done.current = true;
    close(true);
  }, [accepted, joining, close]);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    close(true);
  };
  // Somebody new who stopped half-way: back to the question where it stopped. Only new terms are read in the sheet.
  useEffect(() => { if (me && !me.termsAccepted && !me.name) setJoining(true); }, [me]);
  if (joining) return <div className="we"><Wait blocks={[1, 1, 1]} height={260} /><Join onDone={finish} onLeave={() => close()} /></div>;
  if (session.status === 'error') return <div className="we"><Problem height={300} onAgain={session.refetch}>{problem?.body}</Problem></div>;
  if (!session.data || !me || accepted) return <div className="we"><Wait blocks={[1, 1, 1]} height={260} /></div>;
  return (
    <Consents
      session={session.data}
      onDone={finish}
      intro={<SheetHead title={t('newTerms')} sub={t('newTermsText')} />}
    />
  );
}
