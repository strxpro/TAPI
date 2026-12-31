/** „Co lubisz”: the same ball of balls as in the registration, on a field of colour from edge to edge. Saved by itself. */
import { data, useMutation, useSession } from '../../api';
import type { InterestId } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Nazwa, Screen } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { Kule } from '../rejestracja/Kule';
import { sayWhy, useWish } from '../ustawienia/parts';
import { copy } from './copy';
import './ja.css';

export default function Interests() {
  const t = useT(copy);
  const me = useSession()?.me;
  const update = useMutation('profile.update');
  const [mine, wish] = useWish<InterestId[]>(me?.interests ?? [], async (interests) => {
    const done = await update.run({ interests });
    if (!done.ok) sayWhy(done.error);
    // The order of places in „Odkrywaj” comes from the server and depends on this.
    else data.refreshAll();
    return done.ok;
  });
  return (
    <Screen onClose={() => router.back()}>
      <div className="me-globe" {...barwa(325)}>
        <h1><Nazwa max={60} lines={1}>{t('likesTitle')}</Nazwa></h1>
        <p key={mine.length} className="k-quick" role="status">{mine.length ? t('likesSome', { count: mine.length }) : t('likesNone')}</p>
        <div data-own-drag=""><Kule label={t('likesTitle')} value={mine} onChange={wish} /></div>
      </div>
    </Screen>
  );
}
