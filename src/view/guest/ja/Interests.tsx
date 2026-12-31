import { useRef } from 'react';
import { data, useMutation, useSession } from '../../api';
import type { InterestId } from '../../api/contract';
import { INTERESTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, PageHead, Screen, type IconName } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { sayWhy, useWish } from '../ustawienia/parts';
import { barwa } from '../../theme';
import { copy } from './copy';
import './ja.css';

const ALL: readonly (readonly [InterestId, IconName, number])[] = [
  ['coffee', 'cup', 60], ['breakfast', 'sun', 78], ['dinner', 'fork', 37], ['street_food', 'bike', 24], ['sweets', 'cake', 350], ['live_music', 'music', 293],
  ['clubs', 'glass', 318], ['art', 'image', 250], ['cinema', 'film', 230], ['markets', 'shop', 130], ['books', 'doc', 172], ['vinyl', 'coin', 195],
];

export default function Interests({ entryKey }: ScreenProps<'guest.interests'>) {
  const t = useT(copy);
  const f = useFormat();
  const me = useSession()?.me;
  const update = useMutation('profile.update');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const [mine, wish] = useWish<InterestId[]>(me?.interests ?? [], async (interests) => {
    const done = await update.run({ interests });
    if (!done.ok) sayWhy(done.error);
    // The order of places in „Odkrywaj” comes from the server and depends on this.
    else data.refreshAll();
    return done.ok;
  });
  const flip = (id: InterestId) => {
    const on = mine.includes(id);
    feel(on ? 'cofnij' : 'zatrzask');
    wish(on ? mine.filter((one) => one !== id) : [...mine, id]);
  };
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('likesTitle')} sub={mine.length ? t('likesSome', { count: mine.length }) : t('likesNone')} />
      <div className="me-likes" role="group" aria-label={t('likesTitle')}>
        {ALL.map(([id, icon, hue]) => {
          const on = mine.includes(id);
          return (
            <button key={id} type="button" className="me-like" role="checkbox" aria-checked={on} data-press="" {...barwa(hue)} onClick={() => flip(id)}>
              <Icon key={String(on)} name={on ? 'check' : icon} size={28} weight={on ? 3 : 2} {...(on && { className: 'k-pop' })} />
              <span>{f.pick(INTERESTS[id].name)}</span>
            </button>
          );
        })}
      </div>
    </Screen>
  );
}
