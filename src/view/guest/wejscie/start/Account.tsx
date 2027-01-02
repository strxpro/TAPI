/** From a door to an account: one thing on a screen, and a finger to the right brings the last one back. */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { data, suggestedName, suggestedSurname } from '../../../api';
import { usedStep } from '../../../api/usage';
import { TEXT } from '../../../config/business';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { Button, feel, Field, Problem, Wait } from '../../../kit';
import type { DocId } from '../../../legal';
import { questionsLeft } from '../../rejestracja/asked';
import { copy as asks } from '../../rejestracja/copy';
import { firstHue, Poznaj } from '../../rejestracja/Poznaj';
import { useYear } from '../../rejestracja/useYear';
import { sayWhy } from '../../ustawienia/parts';
import { copy } from '../copy';
import { cleanName, CodeFields, MailField, NAME_MOST, SentTo, useEntry, useTicks } from '../entry';
import { Live } from '../Live';
import { Ways } from '../Ways';
import { play, steps } from './copy';
import { DOOR_HUE } from './Hi';
import { Pages, usePages } from './Pages';
import { Step } from './Step';

const Doc = lazy(() => import('../Doc').then(({ Doc: found }) => ({ default: found })));

type Name = 'mail' | 'code' | 'wait' | 'name' | 'born' | 'last' | 'meet';
const HUES: Record<Name, number> = { mail: DOOR_HUE.have, code: 293, wait: 293, name: 37, born: 203, last: 325, meet: DOOR_HUE.have };
const SAYS = { mail: 'mail', code: 'code', name: 'name', born: 'born', last: 'consents' } as const;

export interface AccountProps {
  /** „Mam już konto” on the greeting, or „Załóż konto” at the end of the guide. */
  kind: 'have' | 'new';
  /** Back to where the door was. */
  onBackOut(): void;
  /** `isNew`: the account was made just now, and the questions after it are behind. */
  onDone(isNew: boolean): void;
}

export function Account({ kind, onBackOut, onDone }: AccountProps) {
  const t = useT(copy);
  const s = useT(steps);
  const p = useT(play);
  const q = useT(asks);
  const by = useEntry();
  const { entry, session, me } = by;
  // Somebody who left half-way is known already: straight to what is missing.
  const [half] = useState(() => data.lack() === 'terms');
  const pages = usePages<Name>(() => (half ? 'wait' : 'mail'));
  const { at, go } = pages;
  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const [nameWrong, setNameWrong] = useState<string | null>(null);
  const born = useYear();
  /** Has a name already: only the terms are new. */
  const [known, setKnown] = useState(false);
  /** What this person is asked between the door and the questions that may be left. */
  const [own, setOwn] = useState<readonly Name[]>([]);
  const [doc, setDoc] = useState<DocId | null>(null);
  const ticks = useTicks(session.data, setDoc, known ? null : born.year);

  const prevOf = (step: Name): Name | null | false => {
    if (step === 'mail') return null;
    if (step === 'code') return by.right ? false : 'mail';
    if (step === 'wait' || step === 'meet') return false;
    // Half-way in, the door they came by is before the first thing that is asked.
    return own[own.indexOf(step) - 1] ?? null;
  };
  const back = useCallback(() => {
    feel('cofnij');
    const prev = prevOf(at);
    if (prev === false) return;
    if (prev === null) return onBackOut();
    if (at === 'code') {
      by.setCode('');
      entry.change();
    }
    pages.back(prev);
  }, [at, onBackOut, entry, by, own]);
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => onBack(() => latest.current()), []);
  useEffect(() => { if (at !== 'wait' && at !== 'meet') usedStep(SAYS[at]); }, [at]);

  const send = async () => {
    if (await by.send()) go('code');
  };
  /** The code was right. Who it is comes with the session. */
  const settled = useRef(false);
  const [right, setRight] = useState(false);
  useEffect(() => {
    // Mostly the session is here before the sign on the figures has been seen: straight on, without a screen in between.
    if (!(at === 'wait' || (at === 'code' && right)) || settled.current) return;
    if (!me) return at === 'code' ? go('wait') : undefined;
    settled.current = true;
    if (me.termsAccepted) return onDone(false);
    const given = me.name || suggestedName();
    setKnown(Boolean(me.name));
    setName(given);
    setSurname(suggestedSurname());
    // Google has said the name: only what is missing is asked.
    const asked: Name[] = me.name ? ['last'] : [...(given ? [] : ['name' as const]), 'born', 'last'];
    setOwn(asked);
    go(asked[0]!);
  }, [at, me, right]);
  const named = () => {
    const clean = cleanName(name);
    if (clean && clean.length <= NAME_MOST) return go('born');
    feel('odmowa');
    setNameWrong(t('nameWrong', { max: NAME_MOST }));
  };
  const enter = async () => {
    if (!(await ticks.send(known ? null : cleanName(name)))) return;
    if (known) return onDone(false);
    const family = cleanName(surname);
    if (family) {
      const saved = await data.write('profile.update', { surname: family });
      if (!saved.ok) sayWhy(saved.error);
    }
    go('meet');
  };

  const before = (kind === 'new' && !half ? 2 : 0);
  const of = before + (own.length || 3) + (me ? questionsLeft(me).filter((one) => one !== 'born').length : 4);
  /** Somebody we may know is not told how long it takes before we know whether it does. */
  const progress = (step: Name) => (known || (!own.length && kind === 'have') ? undefined : { at: step === 'mail' ? 1 : step === 'code' ? 2 : before + own.indexOf(step) + 1, of });
  const screen = (step: Name): ReactNode => {
    switch (step) {
      case 'mail':
        return (
          <Step ask={s(kind === 'have' ? 'mailHave' : 'mailNew')} onBack={back} progress={progress(step)} onSubmit={() => void send()}
            foot={<Button busy={entry.busy === 'send'} onPress={() => void send()}>{t('send')}</Button>}>
            <MailField by={by} />
            <Ways ways={by.ways} onIn={() => go('wait')} />
          </Step>
        );
      case 'code':
        return (
          <Step ask={t('sixDigits')} sub={<SentTo by={by} onChange={() => pages.back('mail')} />} onBack={back} progress={progress(step)} foot={null}>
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
          <Step ask={s('nameAsk')} onBack={back} progress={progress(step)} onSubmit={named} foot={<Button arrow onPress={named}>{p('next')}</Button>}>
            <Live label={t('name')} sample={s('nameSample')} value={name} onChange={(value) => { setName(value); setNameWrong(null); }} focus="now" room="clamp(70px, 14vh, 120px)" most={104} maxLength={NAME_MOST}
              autoComplete="given-name" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" error={nameWrong ?? ticks.nameError} hint={t('nameHint')} />
            <Field look="word" label={s('surname')} value={surname} onChange={setSurname} hint={s('surnameHint')} maxLength={TEXT.personName} autoComplete="family-name" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" />
          </Step>
        );
      case 'born':
        return (
          <Step whole ask={q('bornAsk')} sub={born.why} onBack={back} progress={progress(step)}
            foot={<Button arrow={born.ready} disabled={!born.ready} onPress={() => go('last')}>{born.word}</Button>}>
            {born.wheel}
          </Step>
        );
      case 'last':
        return (
          <Step ask={known ? t('newTerms') : s('lastAsk')} sub={known ? t('newTermsText') : undefined} onBack={back} progress={progress(step)} onSubmit={() => void enter()} foot={<Button busy={ticks.busy} onPress={() => void enter()}>{known ? t('accept') : t('enter')}</Button>}>
            {ticks.fields}
          </Step>
        );
      case 'meet':
        return me ? <Poznaj me={me} done={before + own.length} onEnd={() => onDone(true)} /> : null;
    }
  };
  return (
    <div ref={pages.box} className="ws-account" role="dialog" aria-modal="true" aria-label={t('hello')}>
      <Pages pages={pages} hue={(step) => (step === 'meet' && me ? firstHue(me) : HUES[step])} asleep={doc !== null} before={prevOf} onBack={back}>{screen}</Pages>
      {doc ? <div className="ws-layer ws-doc" data-over=""><Suspense fallback={<Wait rows={6} />}><Doc id={doc} onBack={() => setDoc(null)} /></Suspense></div> : null}
    </div>
  );
}
