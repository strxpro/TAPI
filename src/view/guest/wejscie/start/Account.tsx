/** From a door to an account: one question on a screen, each opened by the pin from the button that was touched. */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { data, suggestedName } from '../../../api';
import { emptyDraft, keepDraft } from '../../../biz/start/draft';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { Button, feel, Icon, Nazwa, Problem, say, Wait, zoom, type Box } from '../../../kit';
import type { DocId } from '../../../legal';
import { barwa } from '../../../theme';
import { copy } from '../copy';
import { cleanName, CodeFields, MailField, NAME_MOST, SentTo, useEntry, useTicks } from '../entry';
import { pinOn, readyToJoin } from '../Join';
import { Live } from '../Live';
import { Ways } from '../Ways';
import { burst } from './burst';
import { steps } from './copy';
import { DOOR_HUE } from './Hi';
import { Opening } from './Opening';
import { Step } from './Step';
import { VenueAsk, type Mine } from './Venue';

/** What a new person is asked after the code: a pack of its own, it knows by itself what is missing. */
const Rejestracja = lazy(() => import('../../rejestracja/Rejestracja'));
const Doc = lazy(() => import('../Doc').then(({ Doc: found }) => ({ default: found })));

type Kind = 'have' | 'biz';
type Name = 'venue' | 'mail' | 'code' | 'wait' | 'join' | 'name' | 'ticks' | 'hello';
const HUES: Record<Name, number | null> = { venue: null, mail: null, code: 293, wait: 293, join: 92, name: 37, ticks: 232, hello: 92 };
/** Where the phone's "back" leads. Not there: nowhere, the step before is over for good. */
const BEFORE: Partial<Record<Name, Name>> = { code: 'mail', ticks: 'name' };

export interface AccountProps {
  kind: Kind;
  /** Back to the greeting. */
  onBackOut(): void;
  /** `biz`: the way to the desk; `venueId` when the named place is already theirs. */
  onDone(how: { name: string; isNew: boolean; biz: boolean; venueId?: string }): void;
}

export function Account({ kind, onBackOut, onDone }: AccountProps) {
  const t = useT(copy);
  const s = useT(steps);
  const by = useEntry();
  const { entry, session, me } = by;
  const box = useRef<HTMLDivElement>(null);
  const [{ at, under, from }, setAt] = useState<{ at: Name; under: Name | null; from: Box | null }>(() => (
    // Somebody who left the questions half-way is known already: straight back to them.
    { at: kind === 'biz' ? 'venue' : data.lack() === 'terms' ? 'join' : 'mail', under: null, from: null }));
  const [venueName, setVenueName] = useState('');
  const [mine, setMine] = useState<Mine | null>(null);
  const [name, setName] = useState('');
  const [nameWrong, setNameWrong] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [doc, setDoc] = useState<DocId | null>(null);
  const ticks = useTicks(session.data, setDoc);

  /** The next screen grows out of the button at the bottom. */
  const go = useCallback((to: Name) => {
    const from = pinOn(box.current?.querySelector('.ws-layer:last-of-type footer .k-button') ?? box.current?.querySelector('.we-code-ok'), box.current);
    setAt((old) => ({ at: to, under: old.at, from }));
  }, []);
  const back = useCallback(() => {
    feel('cofnij');
    if (at === 'code') by.setCode('');
    if (at === 'mail' && kind === 'biz') return setAt({ at: 'venue', under: null, from: null });
    if (at === 'mail' || at === 'venue') return onBackOut();
    const to = BEFORE[at];
    if (at === 'code') entry.change();
    if (to) setAt({ at: to, under: null, from: null });
  }, [at, kind, onBackOut, entry, by]);
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => onBack(() => latest.current()), []);

  const send = async () => {
    if (!(await by.send())) return;
    go('code');
    if (kind === 'have') void readyToJoin().catch(() => undefined);
  };
  /** The code was right. Who it is comes with the session. */
  const settled = useRef(false);
  const [right, setRight] = useState(false);
  useEffect(() => {
    // Mostly the session is here before the sign on the figures has been seen: straight on, without a screen in between.
    if (!(at === 'wait' || (at === 'code' && right)) || settled.current) return;
    if (!me) return at === 'code' ? go('wait') : undefined;
    settled.current = true;
    if (me.termsAccepted) return kind === 'biz' ? go('hello') : end();
    setIsNew(true);
    // Whoever comes to run a venue says only their name: the questions of a guest can wait.
    if (kind === 'have') return go('join');
    setName(me.name || suggestedName());
    go('name');
  }, [at, me, go, kind, right]);
  const toTicks = () => {
    const clean = cleanName(name);
    if (!clean || clean.length > NAME_MOST) {
      feel('odmowa');
      return setNameWrong(t('nameWrong', { max: NAME_MOST }));
    }
    go('ticks');
  };
  const enter = async () => {
    if (await ticks.send(me?.name ? null : cleanName(name))) go('hello');
    else if (ticks.nameError) setAt({ at: 'name', under: null, from: null });
  };

  /** What was found before signing in is checked again now: somebody may run it already. */
  const [handing, setHanding] = useState(false);
  const toVenue = async () => {
    if (!me || !mine) return;
    setHanding(true);
    let claim = false;
    if (mine.id) {
      try {
        if ((await data.engine.call('biz.venues.mine')).some(({ id }) => id === mine.id)) return onDone({ name: me.name, isNew, biz: true, venueId: mine.id });
        const rows = await data.engine.call('biz.venues.search', { q: mine.name });
        const row = rows.find(({ id }) => id === mine.id);
        claim = Boolean(row?.claimable);
        if (row && !claim) say(s('venueTaken'), { at: 'top' });
      } catch {
        // The first screen of the panel asks for the name again and says itself what is wrong.
      }
    }
    keepDraft(claim && mine.id ? { ...emptyDraft(me.id), step: 'contact', claim: true, venueId: mine.id, name: mine.name } : { ...emptyDraft(me.id), step: mine.id ? 'find' : 'kind', name: mine.name });
    setHanding(false);
    onDone({ name: me.name, isNew, biz: true });
  };
  const end = () => onDone({ name: me?.name ?? cleanName(name), isNew, biz: false });

  const screen = (step: Name): ReactNode => {
    switch (step) {
      case 'venue':
        return <VenueAsk value={venueName} onType={setVenueName} onBack={back} onMine={(next) => { setMine(next); go('mail'); }} />;
      case 'mail':
        return (
          <Step ask={s(kind === 'have' ? 'mailHave' : 'mailBiz')} onBack={back} onSubmit={() => void send()}
            sub={kind === 'biz' && mine ? s(mine.id ? 'mailBizSub' : 'mailBizNew', { name: mine.name }) : undefined}
            foot={<Button busy={entry.busy === 'send'} onPress={() => void send()}>{t('send')}</Button>}>
            <MailField by={by} sample={s('mailSample')} room="clamp(120px, 22vh, 190px)" most={84} />
            <Ways ways={by.ways} onIn={() => go('wait')} />
          </Step>
        );
      case 'code':
        return (
          <Step ask={t('sixDigits')} sub={<SentTo by={by} onChange={() => setAt({ at: 'mail', under: null, from: null })} />} onBack={back} foot={null}>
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
          <Step ask={s('nameAsk')} onSubmit={toTicks} foot={<Button arrow onPress={toTicks}>{s('go')}</Button>}>
            <Live label={t('name')} sample={s('nameSample')} value={name} onChange={(value) => { setName(value); setNameWrong(null); }} focus="now" room="clamp(120px, 24vh, 210px)" most={150} maxLength={NAME_MOST}
              autoComplete="given-name" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" error={nameWrong ?? ticks.nameError} hint={t('nameHint')} />
          </Step>
        );
      case 'ticks':
        return (
          <Step ask={s('termsAsk')} onBack={back} onSubmit={() => void enter()} foot={<Button busy={ticks.busy} disabled={!ticks.ready} onPress={() => void enter()}>{t('enter')}</Button>}>
            {ticks.fields}
          </Step>
        );
      case 'hello':
        return <Hello name={me?.name || cleanName(name)} isNew={isNew} busy={handing} onNext={() => void toVenue()} biz={kind === 'biz'} />;
      case 'join':
        return null;
    }
  };
  const shown = under && under !== at ? [under, at] : [at];
  return (
    <div ref={box} className="ws-account" role="dialog" aria-modal="true" aria-label={t('hello')}>
      {shown.map((step) => (
        <Opening key={step} from={step === at ? from : null} onOpen={step === at ? () => setAt((old) => (old.at === step && old.under ? { ...old, under: null } : old)) : undefined}>
          {step === 'join' ? (
            <Suspense fallback={<div className="ws-paint" {...barwa(92)}><Wait blocks={[1, 1, 1]} height={260} /></div>}>
              <Rejestracja iris={false} go={s('goGuide')} onDone={({ name: said }) => onDone({ name: said, isNew: true, biz: false })} onLeave={onBackOut} />
            </Suspense>
          ) : <div className="ws-paint" {...barwa(HUES[step] ?? DOOR_HUE[kind])} data-step={step} inert={step !== at || doc !== null}>{screen(step)}</div>}
        </Opening>
      ))}
      {doc ? <div className="ws-layer ws-doc"><Suspense fallback={<Wait rows={6} />}><Doc id={doc} onBack={() => setDoc(null)} /></Suspense></div> : null}
    </div>
  );
}

function Hello({ name, isNew, biz, busy, onNext }: { name: string; isNew: boolean; biz: boolean; busy: boolean; onNext(): void }) {
  const s = useT(steps);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      feel(isNew ? 'konfetti' : 'zgoda');
      const el = box.current;
      if (!el || !isNew) return;
      const [w, h] = [el.clientWidth, el.clientHeight];
      burst(el, 0, h * 0.72, { count: 22, power: 1250, way: 28, fan: 60, hues: [355, 232, 37], size: 30, ms: 1700 });
      burst(el, w, h * 0.72, { count: 22, power: 1250, way: -28, fan: 60, hues: [150, 293, 325], size: 30, ms: 1700 });
    }, 320);
    return () => clearTimeout(timer);
  }, []);
  const go = isNew && !biz ? s('go') : s(biz ? 'toVenue' : 'toCity');
  return (
    <div ref={box} className="ws-hello">
      <div role="status"><Nazwa as="h1" lines={3} max={150 / zoom()}>{s('hello', { name })}</Nazwa></div>
      <p>{s(biz ? 'savedBiz' : isNew ? 'saved' : 'again')}</p>
      <footer><Button arrow busy={busy} onPress={onNext}>{go}</Button></footer>
    </div>
  );
}
