import { useEffect, useRef } from 'react';
import { useProblem, useQuery } from '../../api';
import { Problem, Text, Wait, Word } from '../../kit';
import { useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { Consents } from './Consents';
import { copy } from './copy';
import './wejscie.css';

/** Signed in, but the terms are new since the last visit (or were never accepted). */
export default function Terms({ close }: SheetProps<'terms'>) {
  const t = useT(copy);
  const session = useQuery('session.get');
  const problem = useProblem(session.error);
  const me = session.data?.me;
  const done = useRef(false);
  const accepted = Boolean(me?.termsAccepted);
  useEffect(() => {
    if (!accepted || done.current) return;
    done.current = true;
    close(true);
  }, [accepted, close]);
  if (session.status === 'error') return <div className="w" style={{ paddingTop: 72 }}><Problem height={300} onAgain={session.refetch}>{problem?.body}</Problem></div>;
  if (!session.data || !me || accepted) return <div className="w" style={{ paddingTop: 72 }}><Wait blocks={[1, 1, 1]} height={260} /></div>;
  return (
    <Consents
      session={session.data}
      onDone={() => {
        if (done.current) return;
        done.current = true;
        close(true);
      }}
      {...(me.name && {
        intro: (
          <>
            <div className="w-head"><Word heading={2} height={104} valign="middle">{t('newTerms')}</Word></div>
            <Text kind="small" className="w-line">{t('newTermsText')}</Text>
          </>
        ),
      })}
    />
  );
}
