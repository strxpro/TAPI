/** From a door to an account: one question on a screen, each opened by the pin from the button that was touched. */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { data, suggestedName } from '../../../api';
import { emptyDraft, keepDraft } from '../../../biz/start/draft';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { Button, feel, Nazwa, PIN, Problem, say, Wait, zoom, type Box } from '../../../kit';
import type { DocId } from '../../../legal';
import { barwa } from '../../../theme';
import { copy } from '../copy';
import { cleanName, CodeFields, MailField, NAME_MOST, SentTo, useEntry, useTicks } from '../entry';
import { Live } from '../Live';
import { Ways } from '../Ways';
import { burst } from './burst';
import { steps } from './copy';
import { DOOR_HUE } from './Hi';
import { Opening } from './Opening';
import { Step } from './Step';
import { VenueAsk, type Mine } from './Venue';

const Doc = lazy(() => import('../Doc').then(({ Doc: found }) => ({ default: found })));

type Kind = 'have' | 'new' | 'biz';
type Name = 'venue' | 'mail' | 'code' | 'wait' | 'name' | 'hello';
const HUES: Record<Name, number | null> = { venue: null, mail: null, code: 293, wait: 293, name: 37, hello: 92 };
/** Where the phone's "back" leads. Not there: nowhere, the step before is over for good. */
const BEFORE: Partial<Record<Name, Name>> = { code: 'mail' };

/** A small pin in the middle of `el`, in the corner of the frame of the app. */
function pinOn(el: Element | null | undefined, room: Element | null | undefined): Box | null {
  const box = el?.getBoundingClientRect();
  const frame = room?.getBoundingClientRect();
  if (!box || !frame || !box.width) return null;
  const w = 58;
  return { x: box.left - frame.left + box.width / 2 - w / 2, y: box.top - frame.top + box.height / 2 - (w * PIN) / 2, w, h: w * PIN };
}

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
    // Somebody who left half-way is known already: straight to what is missing.
    { at: kind === 'biz' ? 'venue' : data.lack() === 'terms' ? 'wait' : 'mail', under: null, from: null }));
  const [venueName, setVenueName] = useState('');
  const [mine, setMine] = useState<Mine | null>(null);
  const [name, setName] = useState('');
  const [nameWrong, setNameWrong] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);
  /** Has a name already: only the terms are new. */
  const [known, setKnown] = useState(false);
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
    if (at === 'mail' || at === 'venue' || at === 'name') return onBackOut();
    const to = BEFORE[at];
    if (at === 'code') entry.change();
    if (to) setAt({ at: to, under: null, from: null });
  }, [at, kind, onBackOut, entry, by]);
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => onBack(() => latest.current()), []);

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
    if (me.termsAccepted) return kind === 'biz' ? go('hello') : end();
    setIsNew(true);
    setKnown(Boolean(me.name));
    setName(me.name || suggestedName());
    go('name');
  }, [at, me, go, kind, right]);
  const enter = async () => {
    const clean = cleanName(name);
    if (!known && (!clean || clean.length > NAME_MOST)) {
      feel('odmowa');
      return setNameWrong(t('nameWrong', { max: NAME_MOST }));
    }
    if (await ticks.send(known ? null : clean)) go('hello');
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
          <Step ask={s(kind === 'have' ? 'mailHave' : kind === 'new' ? 'mailNew' : 'mailBiz')} onBack={back} onSubmit={() => void send()}
            sub={kind === 'biz' && mine ? s(mine.id ? 'mailBizSub' : 'mailBizNew', { name: mine.name }) : undefined}
            foot={<Button busy={entry.busy === 'send'} onPress={() => void send()}>{t('send')}</Button>}>
            <MailField by={by} />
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
          <Step ask={known ? t('newTerms') : s('nameAsk')} sub={known ? t('newTermsText') : undefined} onBack={back} onSubmit={() => void enter()} foot={<Button busy={ticks.busy} onPress={() => void enter()}>{t('enter')}</Button>}>
            {known ? null : (
              <Live label={t('name')} sample={s('nameSample')} value={name} onChange={(value) => { setName(value); setNameWrong(null); }} focus="now" room="clamp(70px, 14vh, 120px)" most={104} maxLength={NAME_MOST}
                autoComplete="given-name" autoCapitalize="words" autoCorrect="off" enterKeyHint="done" error={nameWrong ?? ticks.nameError} hint={t('nameHint')} />
            )}
            {ticks.fields}
          </Step>
        );
      case 'hello':
        return <Hello name={me?.name || cleanName(name)} isNew={isNew} busy={handing} onNext={() => (kind === 'biz' ? void toVenue() : end())} kind={kind} />;
    }
  };
  const shown = under && under !== at ? [under, at] : [at];
  return (
    <div ref={box} className="ws-account" role="dialog" aria-modal="true" aria-label={t('hello')}>
      {shown.map((step) => (
        <Opening key={step} from={step === at ? from : null} onOpen={step === at ? () => setAt((old) => (old.at === step && old.under ? { ...old, under: null } : old)) : undefined}>
          <div className="ws-paint" {...barwa(HUES[step] ?? DOOR_HUE[kind === 'new' ? 'have' : kind])} data-step={step} inert={step !== at || doc !== null}>{screen(step)}</div>
        </Opening>
      ))}
      {doc ? <div className="ws-layer ws-doc"><Suspense fallback={<Wait rows={6} />}><Doc id={doc} onBack={() => setDoc(null)} /></Suspense></div> : null}
    </div>
  );
}

function Hello({ name, isNew, kind, busy, onNext }: { name: string; isNew: boolean; kind: Kind; busy: boolean; onNext(): void }) {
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
  const biz = kind === 'biz';
  const go = s(biz ? 'toVenue' : kind === 'have' && isNew ? 'go' : 'toCity');
  return (
    <div ref={box} className="ws-hello">
      <div role="status"><Nazwa as="h1" lines={3} max={150 / zoom()}>{s('hello', { name })}</Nazwa></div>
      <p>{s(biz ? 'savedBiz' : isNew ? 'saved' : 'again')}</p>
      <footer><Button arrow busy={busy} onPress={onNext}>{go}</Button></footer>
    </div>
  );
}
