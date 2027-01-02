/**
 * Right after a new account: what one likes, where one knows us from, with whom one goes out, where one lives, and hello. Only what is not
 * known yet is asked, and every question can be left: they wait on the card in „Profil”. Never in the middle of something else, where the
 * person goes straight back to it.
 */
import { useEffect, useRef, useState } from 'react';
import { data, useMutation } from '../../api';
import type { InterestId, Me } from '../../api/contract';
import { usedStep } from '../../api/usage';
import { onBack } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Nazwa, zoom } from '../../kit';
import { sayWhy } from '../ustawienia/parts';
import { burst } from '../wejscie/start/burst';
import { play, steps } from '../wejscie/start/copy';
import { Pages, usePages } from '../wejscie/start/Pages';
import { Step } from '../wejscie/start/Step';
import { questionsLeft, type Question } from './asked';
import { copy } from './copy';
import { Dom } from './Dom';
import { Kafle } from './Kafle';
import { Kule } from './Kule';
import '../wejscie/start/start.css';
import { useYear } from './useYear';
import './poznaj.css';

type Name = Question | 'hello';
const HUES: Record<Name, number> = { likes: 232, born: 355, heard: 62, with: 293, home: 203, hello: 350 };
/** The colour of the first one, for whoever stands behind it. */
export const firstHue = (me: Me): number => HUES[questionsLeft(me)[0] ?? 'hello'];

/** `done`: so many steps of the same way are behind already. */
export function Poznaj({ me, done = 0, onEnd }: { me: Me; done?: number; onEnd(): void }) {
  const t = useT(copy);
  const p = useT(play);
  const [todo] = useState<readonly Name[]>(() => [...questionsLeft(me), 'hello']);
  const pages = usePages<Name>(() => todo[0]!);
  const { at, go, back } = pages;
  const [likes, setLikes] = useState<InterestId[]>(me.interests);
  const update = useMutation('profile.update');
  const next = () => go(todo[todo.indexOf(at) + 1] ?? 'hello');
  const born = useYear();
  const date = async () => {
    if (!born.ready || update.busy) return;
    const saved = await update.run({ birthYear: born.year });
    if (!saved.ok) return sayWhy(saved.error);
    next();
  };
  const take = async () => {
    if (!likes.length || update.busy) return;
    const saved = await update.run({ interests: likes });
    if (!saved.ok) return sayWhy(saved.error);
    // The order of places in the city behind it comes from the server and depends on this.
    data.refreshAll();
    next();
  };
  /** The account is made: before the first question there is nothing to go back to. */
  const before = (step: Name): Name | false => (step === 'hello' ? false : todo[todo.indexOf(step) - 1] ?? false);
  const last = () => {
    feel('cofnij');
    if (at === 'hello') return onEnd();
    const prev = before(at);
    if (prev) back(prev);
    else go('hello');
  };
  const latest = useRef(last);
  latest.current = last;
  useEffect(() => onBack(() => latest.current()), []);
  useEffect(() => usedStep(at === 'hello' ? 'ready' : at), [at]);

  const of = done + todo.length - 1;
  return (
    <div ref={pages.box} className="ws-account" role="dialog" aria-modal="true" aria-label={t('meet')}>
      <Pages pages={pages} hue={(step) => HUES[step]} before={before} onBack={last}>{(step) => {
        if (step === 'hello') return <Hello name={me.name} onNext={onEnd} />;
        const common = { ask: t(`${step}Ask`), sub: t(`${step}Why`), progress: { at: done + todo.indexOf(step) + 1, of }, skip: { word: p('skip'), run: next }, onBack: before(step) ? last : undefined };
        return step === 'likes' ? (
          <Step {...common} whole onSubmit={() => void take()}
            foot={<Button disabled={!likes.length} busy={update.busy} onPress={() => void take()}>{likes.length ? t('likesTake', { count: likes.length }) : t('likesNone')}</Button>}>
            <div className="rj-likes" data-own-drag=""><Kule label={t('likesAsk')} value={likes} onChange={setLikes} /></div>
          </Step>
        ) : step === 'born' ? (
          <Step {...common} sub={born.why} whole onSubmit={() => void date()} foot={<Button arrow={born.ready} disabled={!born.ready} busy={update.busy} onPress={() => void date()}>{born.word}</Button>}>{born.wheel}</Step>
        ) : step === 'home' ? <Step {...common} whole foot={null}><Dom said={me.home?.id} onSaved={next} /></Step>
          : <Step {...common} foot={null}><div className="rj-heard"><Kafle ask={step} said={step === 'heard' ? me.heardFrom : me.goesWith} onSaved={next} /></div></Step>;
      }}</Pages>
    </div>
  );
}

function Hello({ name, onNext }: { name: string; onNext(): void }) {
  const s = useT(steps);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      feel('konfetti');
      const el = box.current;
      if (!el) return;
      const [w, h] = [el.clientWidth, el.clientHeight];
      burst(el, 0, h * 0.72, { count: 7, power: 1250, way: 28, fan: 60, hues: [92, 232, 37], size: 44, ms: 1500 });
      burst(el, w, h * 0.72, { count: 7, power: 1250, way: -28, fan: 60, hues: [62, 293, 203], size: 44, ms: 1500 });
    }, 420);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div ref={box} className="ws-hello">
      <div role="status"><Nazwa as="h1" lines={4} max={96 / zoom()}>{s('hello', { name })}</Nazwa></div>
      <p>{s('saved')}</p>
      <footer><Button arrow onPress={onNext}>{s('toCity')}</Button></footer>
    </div>
  );
}
