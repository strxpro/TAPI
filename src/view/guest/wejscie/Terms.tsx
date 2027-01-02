import { useEffect, useRef } from 'react';
import { useProblem, useQuery } from '../../api';
import { Problem, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { meetNew } from './after';
import { Consents } from './Consents';
import './wejscie.css';

/** Signed in, but the terms are new since the last visit, or the registration was never finished. */
export default function Terms({ params, close }: SheetProps<'terms'>) {
  const session = useQuery('session.get');
  const problem = useProblem(session.error);
  const me = session.data?.me;
  const done = useRef(false);
  const accepted = Boolean(me?.termsAccepted);
  /** The page with the name says itself when it is done. */
  const asked = useRef(false);
  const finish = (name?: string) => {
    if (done.current) return;
    done.current = true;
    if (name && params.reason === 'new') meetNew(close);
    else close(true);
  };
  useEffect(() => { if (accepted && !asked.current) finish(); }, [accepted]);
  if (session.status === 'error') return <div className="we"><Problem height={300} onAgain={session.refetch}>{problem?.body}</Problem></div>;
  if (!session.data || !me || (accepted && !asked.current)) return <div className="we"><Wait blocks={[1, 1, 1]} height={260} /></div>;
  asked.current = true;
  return <Consents session={session.data} onDone={finish} />;
}
