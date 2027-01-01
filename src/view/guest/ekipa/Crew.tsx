/** The tab „Znajomi”: the people I know and what we talk about. Two places and one „+”. */
import { useEffect, useRef } from 'react';
import { requireSession, usePages, useQuery, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, PageHead, Pasek, Screen, Wait } from '../../kit';
import { sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import { preload, type RouteName, type ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { useLook } from '../miasto/known';
import { choosePart, HUE, usePart, type Part } from './part';
import { People } from './People';
import { Start } from './Start';
import { Talks } from './Talks';
import { words } from './words';
import '../rozmowa/talk.css';
import './ekipa.css';

const PARTS: readonly Part[] = ['people', 'talks'];

/** Where one goes from here: on the way as soon as somebody is in the tab, so none of them opens as an empty page. */
const NEXT: readonly RouteName[] = ['guest.friend', 'guest.moment', 'guest.stories', 'guest.talk', 'guest.moment-new', 'guest.ranking', 'guest.capsules', 'guest.groups', 'guest.capsule'];

export default function Crew({ entryKey, active }: ScreenProps<'guest.crew'>) {
  const t = useT(words);
  const session = useSession();
  const inside = Boolean(session?.me?.termsAccepted);
  const part = usePart();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, HUE);
  useEffect(() => {
    if (!inside || !active) return;
    const timer = setTimeout(() => { for (const name of NEXT) void preload(name).catch(() => undefined); }, 250);
    return () => clearTimeout(timer);
  }, [inside, active]);
  const ground = useLook() === 'dark' ? 'glow' : 'full';
  const badge = useQuery('friends.badge', {}, { enabled: inside, pollMs: active ? 20_000 : false }).data;
  /** With nothing here yet the „+” is the one big button of the page. */
  const none: Record<Part, boolean> = { people: useQuery('friends.list', {}, { enabled: inside }).data?.length === 0, talks: usePages('talks.list', {}, { enabled: inside }).data?.items.length === 0 };
  const count: Record<Part, number> = { people: badge?.asks ?? 0, talks: (badge?.talks ?? 0) + (badge?.groupAsks ?? 0) + (badge?.capsules ?? 0) };
  if (session && !inside) return <Door ground={ground} />;
  const add = () => {
    feel('dotyk');
    if (part === 'people') sheets.open('crew-invite', { kind: 'friend' });
    else sheets.open('crew-start', {});
  };
  return (
    <div className="zn" {...barwa(HUE)}>
      <Screen scroll scrollRef={box} ground={ground}>
        <PageHead title={t('title')} />
        {session ? (
          <>
            <div className="zn-top">
              <Pasek<Part> label={t('title')} className="zn-parts" height={54} even value={part} onChange={(next) => { choosePart(next); box.current?.scrollTo({ top: 0 }); }}
                options={PARTS.map((id) => ({ id, name: t(id), ...(count[id] > 0 && { art: <b className="zn-count">{count[id]}</b>, label: `${t(id)}, ${t('waiting', { count: count[id] })}` }) }))} />
              {none[part] ? null : <button type="button" className="zn-add" data-press="" onClick={add}><Icon name="plus" size={21} weight={2.8} />{t(part === 'people' ? 'add' : 'startNew')}</button>}
            </div>
            <div key={part} className="zn-part k-rise">{part === 'people' ? <People active={active} /> : <Talks active={active} />}</div>
          </>
        ) : <Wait blocks={[0.6, 1.6, 0.8, 0.8, 0.8]} />}
      </Screen>
    </div>
  );
}

/** Nobody is signed in. */
function Door({ ground }: { ground: 'glow' | 'full' }) {
  const t = useT(words);
  return (
    <div className="zn" {...barwa(HUE)}>
      <Screen ground={ground}>
        <PageHead title={t('title')} />
        <Start text={t('doorText')}>
          <Button onPress={() => void requireSession(() => undefined, 'crew')}>{t('makeAccount')}</Button>
          <Button look="soft" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
        </Start>
      </Screen>
    </div>
  );
}
