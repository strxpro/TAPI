/** The tab „Znajomi”: people, conversations, groups and capsules, each in its own light and one tap away. */
import { useEffect, useRef, type CSSProperties } from 'react';
import { requireSession, useQuery, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, PageHead, Pasek, PIN, pinPath, Screen, Wait, type IconName } from '../../kit';
import { calm } from '../../motion';
import { sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import { preload, type RouteName, type ScreenProps } from '../../shell/routes';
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

/** Where one goes from here: on the way as soon as somebody is in the tab, so none of them opens as an empty page. */
const NEXT: readonly RouteName[] = ['guest.friend', 'guest.moment', 'guest.stories', 'guest.talk', 'guest.moment-new', 'guest.capsule', 'guest.capsule-new'];

export default function Crew({ entryKey, active }: ScreenProps<'guest.crew'>) {
  const t = useT(words);
  const session = useSession();
  const inside = Boolean(session?.me?.termsAccepted);
  const part = usePart();
  const box = useRef<HTMLDivElement>(null);
  const hue = inside ? PART_HUE[part] : PART_HUE.people;
  useScroll(entryKey, box);
  useEffect(() => {
    if (!inside || !active) return;
    const timer = setTimeout(() => { for (const name of NEXT) void preload(name).catch(() => undefined); }, 250);
    return () => clearTimeout(timer);
  }, [inside, active]);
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

const DOOR: readonly { id: 'door1' | 'door2' | 'door3' | 'door4'; icon: IconName; hue: number; to: Part }[] = [
  { id: 'door1', icon: 'people', hue: 92, to: 'people' }, { id: 'door2', icon: 'chat', hue: 232, to: 'talks' }, { id: 'door3', icon: 'image', hue: 37, to: 'people' }, { id: 'door4', icon: 'lock', hue: 355, to: 'capsules' },
];
/** Nobody is signed in: what this place is, in four signs. Each jumps under the finger, asks who it is and leads to its own part. */
function Door({ ground }: { ground: 'glow' | 'full' }) {
  const t = useT(words);
  const enter = async (to: Part, sign: Element | null) => {
    feel('dotyk');
    if (sign && !calm()) await sign.animate([{ transform: 'none' }, { transform: 'scale(1.12, .84)', offset: 0.22 }, { transform: 'translateY(-26px) scale(.94, 1.1) rotate(-7deg)', offset: 0.55 }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3,.9,.4,1)' }).finished.catch(() => undefined);
    await requireSession(() => choosePart(to), 'crew');
  };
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
          {DOOR.map(({ id, icon, hue, to }, i) => (
            <li key={id} className="k-rise" style={{ '--turn': i } as CSSProperties} {...barwa(hue)}>
              <button type="button" data-press="" onClick={(event) => void enter(to, event.currentTarget.firstElementChild)}><i data-source="" style={{ width: 96, height: 96 * PIN, clipPath: `path('${pinPath(96)}')` }}><Icon name={icon} size={40} weight={2.2} /></i><b>{t(id)}</b></button>
            </li>
          ))}
        </ul>
      </Screen>
    </div>
  );
}
