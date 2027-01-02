/**
 * Right after a new account: what one likes, where one knows us from, and hello. Only what is not known yet is asked, and both
 * questions can be left: they wait on the card in „Profil”. Never in the middle of something else, where the person goes straight back to it.
 */
import { useEffect, useRef, useState } from 'react';
import { data, useMutation } from '../../api';
import type { InterestId, Me } from '../../api/contract';
import { onBack } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Nazwa, zoom } from '../../kit';
import { sayWhy } from '../ustawienia/parts';
import { burst } from '../wejscie/start/burst';
import { play, steps } from '../wejscie/start/copy';
import { Pages, usePages } from '../wejscie/start/Pages';
import { Step } from '../wejscie/start/Step';
import { copy } from './copy';
import { Kafle } from './Kafle';
import { Kule } from './Kule';
import '../wejscie/start/start.css';
import './poznaj.css';

type Name = 'likes' | 'heard' | 'hello';
const HUES: Record<Name, number> = { likes: 232, heard: 62, hello: 350 };

export function Poznaj({ me, onEnd }: { me: Me; onEnd(): void }) {
  const t = useT(copy);
  const p = useT(play);
  const [todo] = useState<readonly Name[]>(() => [...(me.interests.length ? [] : ['likes' as const]), ...(me.heardFrom ? [] : ['heard' as const]), 'hello']);
  const pages = usePages<Name>(() => todo[0]!);
  const { at, go, back } = pages;
  const [likes, setLikes] = useState<InterestId[]>([]);
  const update = useMutation('profile.update');
  const next = (by?: Element | null) => go(todo[todo.indexOf(at) + 1] ?? 'hello', by);
  const take = async () => {
    if (!likes.length || update.busy) return;
    const done = await update.run({ interests: likes });
    if (!done.ok) return sayWhy(done.error);
    // The order of places in the city behind it comes from the server and depends on this.
    data.refreshAll();
    next();
  };
  const before = () => {
    feel('cofnij');
    if (at === 'hello') return onEnd();
    const last = todo[todo.indexOf(at) - 1];
    if (last) back(last);
    else go('hello');
  };
  const latest = useRef(before);
  latest.current = before;
  useEffect(() => onBack(() => latest.current()), []);

  const skip = { word: p('skip'), run: () => next(pages.box.current?.querySelector('.ws-layer:last-of-type header .k-textbutton')) };
  return (
    <div ref={pages.box} className="ws-account" role="dialog" aria-modal="true" aria-label={t('meet')}>
      <Pages pages={pages} hue={(step) => HUES[step]}>{(step) => (
        step === 'likes' ? (
          <Step ask={t('likesAsk')} skip={skip} onSubmit={() => void take()}
            foot={<Button disabled={!likes.length} busy={update.busy} onPress={() => void take()}>{likes.length ? t('likesTake', { count: likes.length }) : t('likesNone')}</Button>}>
            <div className="rj-likes" data-own-drag=""><Kule label={t('likesAsk')} value={likes} onChange={setLikes} /></div>
          </Step>
        ) : step === 'heard' ? (
          <Step ask={t('heardAsk')} skip={skip} onBack={todo.includes('likes') ? before : undefined} foot={null}>
            <div className="rj-heard"><Kafle onSaved={next} /></div>
          </Step>
        ) : <Hello name={me.name} onNext={onEnd} />
      )}</Pages>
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
      burst(el, 0, h * 0.72, { count: 22, power: 1250, way: 28, fan: 60, hues: [92, 232, 37], size: 30, ms: 1700 });
      burst(el, w, h * 0.72, { count: 22, power: 1250, way: -28, fan: 60, hues: [62, 293, 203], size: 30, ms: 1700 });
    }, 320);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div ref={box} className="ws-hello">
      <div role="status"><Nazwa as="h1" lines={3} max={150 / zoom()}>{s('hello', { name })}</Nazwa></div>
      <p>{s('saved')}</p>
      <footer><Button arrow onPress={onNext}>{s('toCity')}</Button></footer>
    </div>
  );
}
