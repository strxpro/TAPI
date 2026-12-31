/** The tab „Znajomi”: people, conversations, groups and capsules, each in its own light and one tap away. */
import { useRef, type CSSProperties } from 'react';
import { requireSession, useQuery, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, Icon, PageHead, Pasek, PIN, pinPath, Screen, Wait, type IconName } from '../../kit';
import { sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Shelf } from '../kapsula/Shelf';
import { useLook } from '../miasto/known';
import { Groups } from './Groups';
import { choosePart, PART_HUE, usePart, type Part } from './part';
import { People } from './People';
import { Talks } from './Talks';
import { words } from './words';
import '../rozmowa/talk.css';
import './ekipa.css';

const PARTS: readonly Part[] = ['people', 'talks', 'groups', 'capsules'];

export default function Crew({ entryKey, active }: ScreenProps<'guest.crew'>) {
  const t = useT(words);
  const session = useSession();
  const inside = Boolean(session?.me?.termsAccepted);
  const part = usePart();
  const box = useRef<HTMLDivElement>(null);
  const hue = inside ? PART_HUE[part] : PART_HUE.people;
  useScroll(entryKey, box);
  useLight(entryKey, hue);
  const ground = useLook() === 'dark' ? 'glow' : 'full';
  const badge = useQuery('friends.badge', {}, { enabled: inside, pollMs: active ? 20_000 : false }).data;
  const count: Record<Part, number> = { people: badge?.asks ?? 0, talks: badge?.talks ?? 0, groups: badge?.groupAsks ?? 0, capsules: badge?.capsules ?? 0 };
  if (session && !inside) return <Door ground={ground} />;
  return (
    <div className="zn" {...barwa(hue)}>
      <Screen scroll scrollRef={box} ground={ground}>
        <PageHead title={t('title')} />
        {session ? (
          <>
            <Pasek<Part> label={t('title')} className="zn-parts" height={54} value={part} onChange={(next) => { choosePart(next); box.current?.scrollTo({ top: 0 }); }}
              options={PARTS.map((id) => ({ id, name: t(id), ...(count[id] > 0 && { art: <b className="zn-count">{count[id]}</b>, label: `${t(id)}, ${t('waiting', { count: count[id] })}` }) }))} />
            <div key={part} className="zn-part k-rise">
              {part === 'people' ? <People active={active} /> : part === 'talks' ? <Talks active={active} /> : part === 'groups' ? <Groups /> : <Shelf />}
            </div>
          </>
        ) : <Wait blocks={[0.6, 0.9, 0.8, 0.8, 0.8]} />}
      </Screen>
    </div>
  );
}

const DOOR: readonly { id: 'door1' | 'door2' | 'door3' | 'door4'; icon: IconName; hue: number }[] = [
  { id: 'door1', icon: 'people', hue: 166 }, { id: 'door2', icon: 'chat', hue: 232 }, { id: 'door3', icon: 'image', hue: 62 }, { id: 'door4', icon: 'lock', hue: 355 },
];
/** Nobody is signed in: what this place is, in four signs, and one way in. */
function Door({ ground }: { ground: 'glow' | 'full' }) {
  const t = useT(words);
  return (
    <div className="zn" {...barwa(PART_HUE.people)}>
      <Screen ground={ground} footer={(
        <>
          <Button arrow onPress={() => void requireSession(() => undefined, 'crew')}>{t('enter')}</Button>
          <Button look="soft" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
        </>
      )}>
        <PageHead title={t('title')} sub={t('doorText')} />
        <ul className="zn-door">
          {DOOR.map(({ id, icon, hue }, i) => (
            <li key={id} className="k-rise" style={{ '--turn': i } as CSSProperties} {...barwa(hue)}>
              <i style={{ width: 96, height: 96 * PIN, clipPath: `path('${pinPath(96)}')` }}><Icon name={icon} size={40} weight={2.2} /></i><b>{t(id)}</b>
            </li>
          ))}
        </ul>
      </Screen>
    </div>
  );
}
