/** What stands under the card: how to open it, the seven days, a guest's way to an account, the way to the shop. */
import { useEffect } from 'react';
import { requireSession, useQuery, useSession, useTown } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, PIN, pinPath, pressOf, Rzecz, TextButton } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { calm } from '../../motion/spring';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { within } from '../nagrody/shelf';
import { copy } from './copy';
import type { DailyCard } from './daily';

const DAYS = 7;
const SMALL = 31;
const BIG = 42;

/** Seven pins on a string. The last one is bigger, because its prize is. */
export function Tydzien({ done, fresh }: { done: number; fresh: boolean }) {
  const t = useT(copy);
  return (
    <ol className="zd-week" aria-label={t('week', { done })}>
      {Array.from({ length: DAYS }, (_, i) => {
        const w = i === DAYS - 1 ? BIG : SMALL;
        return (
          <li key={i} data-on={i < done || undefined} data-new={(fresh && i === done - 1) || undefined} style={{ width: w, height: w * PIN, clipPath: `path('${pinPath(w)}')`, translate: `0 ${[0, 7, 11, 12, 10, 5, -6][i]}px` }}>{i + 1}</li>
        );
      })}
    </ol>
  );
}

export interface PodProps {
  daily: DailyCard;
  /** The phone listens for a shake. */
  shakes: boolean;
  ask: (() => void) | null;
  /** Opens it without a finger on the paint. */
  onReveal(): void;
}
export function Pod({ daily, shakes, ask, onReveal }: PodProps) {
  const t = useT(copy);
  if (daily.trouble === 'offline') return <p className="zd-say" role="status">{t('net')}</p>;
  if (daily.trouble === 'failed') return <p className="zd-say" role="alert">{t('failed')} <TextButton onPress={daily.again}>{t('again')}</TextButton></p>;
  if (!daily.shown) {
    return (
      <div className="zd-how">
        {calm() ? <Button size="small" onPress={onReveal}>{t('reveal')}</Button> : (
          <>
            <p className="zd-say">{t(shakes ? 'both' : 'finger')}</p>
            {ask ? <TextButton onPress={ask}>{t('wantShake')}</TextButton> : null}
            <button type="button" className="zd-aloud" onClick={onReveal}>{t('reveal')}</button>
          </>
        )}
      </div>
    );
  }
  if (daily.waits && daily.prize?.kind === 'points') {
    return (
      <div className="zd-how">
        <Button size="small" onPress={() => void requireSession(() => undefined, 'points')}>{t('take', { count: daily.prize.points })}</Button>
        <p className="zd-note">{t('waits')}</p>
      </div>
    );
  }
  return (
    <div className="zd-how">
      <Tydzien done={daily.done} fresh={daily.fresh} />
      <p className="zd-note">{t(daily.done === DAYS ? 'tomorrowNew' : daily.done === DAYS - 1 ? 'tomorrowBig' : 'tomorrow')}</p>
    </div>
  );
}

/** The door to the shop, with three of its things looking out. */
export function DoSklepu({ active }: { active: boolean }) {
  const t = useT(copy);
  const { town } = useTown();
  const session = useSession();
  const own = Boolean(session?.me?.termsAccepted && !session.me.blocked);
  const offers = useQuery('coupons.list', { town: town.id, limit: 50 }, { enabled: active }).data?.items;
  const balance = useQuery('points.get', {}, { enabled: active && own }).data?.balance ?? 0;
  const mine = own ? (offers?.filter((one) => within(one, balance)) ?? []) : [];
  // Its first picture is there when the door opens.
  useEffect(() => { if (active) void import('../nagrody/Sklep'); }, [active]);
  // Three places, not three coffees of one café.
  const seen = new Set<string>();
  const things = [...mine, ...(offers ?? [])].filter(({ photo, venue }) => cutOf(photo ?? venue.cover) && !seen.has(venue.id) && seen.add(venue.id)).slice(0, 3);
  const sub = mine.length ? t('afford', { count: mine.length }) : own ? t('saving') : t('look');
  return (
    <button type="button" className="zd-shop" data-press="" data-morph="shop" aria-label={`${t('shop')}. ${sub}`} onClick={(event) => { feel('rosnie'); router.push('guest.shop', {}, pressOf(event, event.currentTarget, 'shop')); }}>
      <span className="zd-shop-words"><b>{t('shop')}</b><small>{sub}</small></span>
      <span className="zd-shop-things" aria-hidden="true">{things.map(({ id, photo, venue }, i) => <i key={id} {...barwa(venue)}><Rzecz picture={photo ?? venue.cover} kind={venue.kind} size={58} turn={[-8, 5, -3][i] ?? 0} /></i>)}</span>
    </button>
  );
}
