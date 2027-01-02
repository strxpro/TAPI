/** From a door to an account: one question on a screen, each opened by the pin from the button that was touched. */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { data, suggestedName } from '../../../api';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { Button, feel, Problem, Wait } from '../../../kit';
import type { DocId } from '../../../legal';
import { Poznaj } from '../../rejestracja/Poznaj';
import { copy } from '../copy';
import { cleanName, CodeFields, MailField, NAME_MOST, SentTo, useEntry, useTicks } from '../entry';
import { Live } from '../Live';
import { Ways } from '../Ways';
import { steps } from './copy';
import { DOOR_HUE } from './Hi';
import { Pages, usePages } from './Pages';
import { Step } from './Step';

const Doc = lazy(() => import('../Doc').then(({ Doc: found }) => ({ default: found })));

type Name = 'mail' | 'code' | 'wait' | 'name' | 'meet';
const HUES: Record<Name, number> = { mail: DOOR_HUE.have, code: 293, wait: 293, name: 37, meet: DOOR_HUE.have };

export interface AccountProps {
  /** „Mam już konto” on the greeting, or „Załóż konto” at the end of the guide. */
  kind: 'have' | 'new';
  /** Back to where the door was. */
  onBackOut(): void;
  /** `isNew`: the account was made just now, and the two questions after it are behind. */
  onDone(isNew: boolean): void;
}

export function Account({ kind, onBackOut, onDone }: AccountProps) {
  const t = useT(copy);
  const s = useT(steps);
  const by = useEntry();
  const { entry, session, me } = by;
  // Somebody who left half-way is known already: straight to what is missing.
  const pages = usePages<Name>(() => (data.lack() === 'terms' ? 'wait' : 'mail'));
  const { at, go } = pages;
  const [name, setName] = useState('');
  const [nameWrong, setNameWrong] = useState<string | null>(null);
  /** Has a name already: only the terms are new. */
  const [known, setKnown] = useState(false);
  const [doc, setDoc] = useState<DocId | null>(null);
  const ticks = useTicks(session.data, setDoc);

  const toMail = () => pages.back('mail');
  const back = useCallback(() => {
    feel('cofnij');
    if (at === 'mail' || at === 'name') return onBackOut();
    if (at !== 'code') return;
    by.setCode('');
    entry.change();
    toMail();
  }, [at, onBackOut, entry, by]);
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => onBack(() => latest.current()), []);

  const send = async () => {
    if (await by.send()) go('code');
  };
  /** The code was right. Who it is comes with the session. */
  const settled = useRef(false);
  const [right, setRight] = useState(false);
  const onward = (to: Name) => go(to, pages.box.current?.querySelector('.we-code-ok'));
  useEffect(() => {
    // Mostly the session is here before the sign on the figures has been seen: straight on, without a screen in between.
    if (!(at === 'wait' || (at === 'code' && right)) || settled.current) return;
    if (!me) return at === 'code' ? onward('wait') : undefined;
    settled.current = true;
    if (me.termsAccepted) return onDone(false);
    setKnown(Boolean(me.name));
    setName(me.name || suggestedName());
    onward('name');
  }, [at, me, right]);
  const enter = async () => {
    const clean = cleanName(name);
    if (!known && (!clean || clean.length > NAME_MOST)) {
      feel('odmowa');
      return setNameWrong(t('nameWrong', { max: NAME_MOST }));
    }
    if (!(await ticks.send(known ? null : clean))) return;
    if (known) onDone(false);
    else go('meet');
  };

  const screen = (step: Name): ReactNode => {
    switch (step) {
      case 'mail':
        return (
          <Step ask={s(kind === 'have' ? 'mailHave' : 'mailNew')} onBack={back} onSubmit={() => void send()}
            foot={<Button busy={entry.busy === 'send'} onPress={() => void send()}>{t('send')}</Button>}>
            <MailField by={by} />
            <Ways ways={by.ways} onIn={() => go('wait')} />
          </Step>
        );
      case 'code':
        return (
          <Step ask={t('sixDigits')} sub={<SentTo by={by} onChange={toMail} />} onBack={back} foot={null}>
            <CodeFields by={by} onIn={() => setRight(true)} />
          </Step>
        );
      case 'wait':
        return (
          <Step ask={t('coming')} foot={null}>
            {session.status === 'error' || (session.status === 'ready' && session.error && !me) ? <Problem height={300} onAgain={session.refetch}>{t('why')}</Problem> : <Wait blocks={[1, 1, 1]} height={260} />}
          </Step>
        );
      case 'name':
        return (
          <Step ask={known ? t('newTerms') : s('nameAsk')} sub={known ? t('newTermsText') : undefined} onBack={back} onSubmit={() => void enter()} foot={<Button busy={ticks.busy} onPress={() => void enter()}>{t('enter')}</Button>}>
            {known ? null : (
              // Google has said the name: nothing to type, so the keyboard does not lie on the rest of the page.
              <Live label={t('name')} sample={s('nameSample')} value={name} onChange={(value) => { setName(value); setNameWrong(null); }} focus={suggestedName() ? undefined : 'now'} room="clamp(70px, 14vh, 120px)" most={104} maxLength={NAME_MOST}
                autoComplete="given-name" autoCapitalize="words" autoCorrect="off" enterKeyHint="done" error={nameWrong ?? ticks.nameError} hint={t('nameHint')} />
            )}
            {ticks.fields}
          </Step>
        );
      case 'meet':
        return me ? <Poznaj me={me} onEnd={() => onDone(true)} /> : null;
    }
  };
  return (
    <div ref={pages.box} className="ws-account" role="dialog" aria-modal="true" aria-label={t('hello')}>
      <Pages pages={pages} hue={(step) => HUES[step]} asleep={doc !== null}>{screen}</Pages>
      {doc ? <div className="ws-layer ws-doc"><Suspense fallback={<Wait rows={6} />}><Doc id={doc} onBack={() => setDoc(null)} /></Suspense></div> : null}
    </div>
  );
}
