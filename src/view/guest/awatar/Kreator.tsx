/**
 * The maker of a face. On top the portrait, which answers every touch; under it one part of the face at a time, shown on
 * the person's own face. Nothing is asked about who somebody is: every kind of every part is for everybody.
 */
import { memo, startTransition, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Pasek, say, useAct } from '../../kit';
import { router } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { closeUp, CLOTHS, GROUND_HUES, HAIRS, isCloth, SKINS } from './draw';
import { useDrawn } from './drawn';
import { Postac, usePinSize } from './Postac';
import { faceOf, PARTS, plainFor, read, write, type Part } from './recipe';

type Tab = 'face' | 'hairs' | 'eyesTab' | 'noseTab' | 'mouthTab' | 'beardTab' | 'glassesTab' | 'hats' | 'ears' | 'clothes' | 'back';
/** What is chosen where. A colour stands above what it paints. */
const TABS: Record<Tab, readonly Part[]> = {
  face: ['skin', 'shape', 'marks'], hairs: ['hairColour', 'hair'], eyesTab: ['eyes', 'brows'], noseTab: ['nose'], mouthTab: ['mouth'], beardTab: ['beard'], glassesTab: ['glasses'], hats: ['hatColour', 'hat'], ears: ['earrings'],
  clothes: ['wearColour', 'wear'], back: ['ground'],
};
const NAMES = Object.keys(TABS) as Tab[];
/** The part that stands for the tab. */
const SIGN: Record<Tab, Part> = { face: 'shape', hairs: 'hair', eyesTab: 'eyes', noseTab: 'nose', mouthTab: 'mouth', beardTab: 'beard', glassesTab: 'glasses', hats: 'hat', ears: 'earrings', clothes: 'wear', back: 'ground' };
const PAINTS: Partial<Record<Part, readonly string[]>> = { skin: SKINS, hairColour: HAIRS, hatColour: CLOTHS, wearColour: CLOTHS };
/** Their first kind is „without”. */
const MAY_LACK = new Set<Part>(['marks', 'beard', 'glasses', 'hat', 'earrings', 'brows']);
/** Hats that are always straw or gold. */
const OWN_PAINT = new Set([0, 9]);
const MOST = 232;
const STEPS = 40;
/** „Zapisane” is read before the screen goes. */
const SEEN_MS = 520;

/** What has been drawn and not saved yet stays for the visit. */
let draft: { id: string; word: string; steps: string[] } | null = null;

export default function Kreator({ entryKey, active }: ScreenProps<'guest.avatar'>) {
  useFullScreen(entryKey);
  const me = useSession()?.me;
  return me ? <Maker id={me.id} worn={me.avatar} was={me.look ?? null} active={active} /> : null;
}

function Maker({ id, worn, was, active }: { id: string; worn: string | null; was: string | null; active: boolean }) {
  const t = useT(copy);
  const [{ word, steps }, setState] = useState(() => (draft?.id === id ? draft : { word: was ?? plainFor(id), steps: [] as string[] }));
  const [tab, setTab] = useState<Tab>('face');
  const recipe = useMemo(() => read(word), [word]);
  const room = useRef<HTMLDivElement>(null);
  const size = usePinSize(room, MOST);
  const page = useRef<HTMLDivElement>(null);
  const update = useMutation('profile.update');
  const changed = word !== (was ?? '') || word !== worn;

  const put = (next: string) => {
    if (next === word) return;
    setState({ word: next, steps: [...steps.slice(1 - STEPS), word] });
  };
  useEffect(() => {
    draft = changed && steps.length ? { id, word, steps } : null;
  }, [id, word, steps, changed]);

  const pick = (part: Part, kind: number) => {
    if (recipe[part] === kind) return feel('ugiecie');
    feel(part in PAINTS ? 'przeskok' : 'klocek');
    put(write({ ...recipe, [part]: kind }));
  };
  const back = () => {
    const last = steps.at(-1);
    if (last === undefined) return feel('odmowa');
    feel('cofnij');
    setState({ word: last, steps: steps.slice(0, -1) });
  };
  const save = useAct(async () => {
    if (!changed) return true;
    const done = await update.run({ look: word });
    if (done.ok) draft = null;
    return done;
  }, { done: t('saved'), back: false });
  const { state } = save;
  useEffect(() => {
    if (state !== 'done') return;
    const timer = setTimeout(() => router.back(), SEEN_MS);
    return () => clearTimeout(timer);
  }, [state]);
  // Said however somebody leaves: the arrow, a finger to the right, the button of the phone.
  const kept = useRef('');
  kept.current = t('kept');
  useEffect(() => () => {
    if (draft) say(kept.current);
  }, []);

  // My own eyes on the tab of the eyes.
  const signs = useDrawn(word, NAMES.length, (n) => closeUp(recipe, SIGN[NAMES[n]!]));
  const hue = GROUND_HUES[recipe.ground] ?? 232;
  return (
    <section className="k-screen aw" data-ground="glow" {...barwa(hue)}>
      <h1 className="k-sr">{t('title')}</h1>
      <div className="aw-stage">
        <IconButton icon="back" look="ink" label={t('leave')} onPress={() => router.back()} className="aw-back" />
        <Tool sign={<Icon name="undo" size={24} weight={2.2} />} name={t('undo')} off={!steps.length} onPress={back} />
        <div ref={room} className="aw-room">{size ? <Postac word={word} size={size} active={active} /> : null}</div>
        <Tool sign={<Dice />} name={t('random')} onPress={() => { feel('rosnie'); put(write(faceOf(Math.random))); }} />
      </div>
      <div className="aw-panel">
        <Pasek<Tab> label={t('parts')} height={58} className="aw-tabs" value={tab} onChange={(next) => { page.current?.scrollTo({ top: 0 }); startTransition(() => setTab(next)); }}
          options={NAMES.map((name, n) => ({ id: name, name: t(name), art: <img className="aw-sign" src={signs[n]} alt="" decoding="async" draggable={false} /> }))} />
        <div ref={page} className="aw-page" key={tab}>
          <Choices tab={tab} word={word} onPick={pick} />
        </div>
        <div className="aw-foot"><Button act={save}>{t('done')}</Button></div>
      </div>
    </section>
  );
}

const Tool = ({ sign, name, off, onPress }: { sign: ReactNode; name: string; off?: boolean; onPress(): void }) => (
  <button type="button" className="aw-tool" data-press="" aria-disabled={off || undefined} onClick={onPress}>
    <span>{sign}</span><b>{name}</b>
  </button>
);

const Dice = () => (
  <svg className="k-icon" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="4.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
    <g fill="currentColor"><circle cx="8.7" cy="8.7" r="1.5" /><circle cx="15.3" cy="8.7" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="8.7" cy="15.3" r="1.5" /><circle cx="15.3" cy="15.3" r="1.5" /></g>
  </svg>
);

/** The portrait answers first, the small pictures a moment later. */
const Choices = memo(function Choices({ tab, word, onPick }: { tab: Tab; word: string; onPick(part: Part, kind: number): void }) {
  const t = useT(copy);
  const recipe = read(word);
  const scarf = isCloth(recipe.hair);
  const parts = TABS[tab].flatMap<Part>((part) => {
    // A scarf and a hat have the colour of a cloth, and a hat of straw has none.
    if (part === 'hairColour' && scarf) return ['hatColour'];
    if (part === 'hatColour' && OWN_PAINT.has(recipe.hat) && !scarf) return [];
    return [part];
  });
  return parts.map((part) =>
    part === 'earrings' && scarf && recipe.hair === 22 ? <p key={part} className="aw-note">{t('underScarf')}</p> : (
      <div key={part} className="aw-group">
        {parts.length > 1 && !(part in PAINTS) && part !== SIGN[tab] ? <h2>{t(part)}</h2> : null}
        {PAINTS[part] ? <Paints part={part} value={recipe[part]} colours={PAINTS[part]} onPick={onPick} /> : <Kinds part={part} word={word} onPick={onPick} />}
      </div>
    ));
}, (a, b) => a.tab === b.tab && a.word === b.word);

function Paints({ part, value, colours, onPick }: { part: Part; value: number; colours: readonly string[]; onPick(part: Part, kind: number): void }) {
  const t = useT(copy);
  return (
    <div className="aw-paints" role="radiogroup" aria-label={t(part)}>
      {colours.map((colour, kind) => (
        <button key={kind} type="button" role="radio" data-press="" aria-checked={value === kind} aria-label={t('one', { name: t(part), n: kind + 1, of: colours.length })} onClick={() => onPick(part, kind)}>
          <i style={{ background: colour }} />
        </button>
      ))}
    </div>
  );
}

function Kinds({ part, word, onPick }: { part: Part; word: string; onPick(part: Part, kind: number): void }) {
  const t = useT(copy);
  const value = read(word)[part];
  // The pictures do not depend on which of them is chosen, so choosing one draws none of them again.
  const base = write({ ...read(word), [part]: 0 });
  const pictures = useDrawn(base, PARTS[part], (kind) => closeUp(read(base), part, kind));
  return (
    <div className="aw-kinds" role="radiogroup" aria-label={t(part)}>
      {Array.from({ length: PARTS[part] }, (_, kind) => (
        <button key={kind} type="button" role="radio" data-press="" aria-checked={value === kind} aria-label={kind === 0 && MAY_LACK.has(part) ? t('none', { name: t(part) }) : t('one', { name: t(part), n: kind + 1, of: PARTS[part] })} onClick={() => onPick(part, kind)}>
          <img src={pictures[kind]} alt="" decoding="async" draggable={false} />
        </button>
      ))}
    </div>
  );
}
