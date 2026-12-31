/** How much of this town is already mine and how much waits. The place I have not been to lies under ice: only a real touch of its sign breaks it. */
import { useEffect, useId, useMemo, useRef, type CSSProperties } from 'react';
import { useQuery, useSession } from '../../api';
import type { VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Okno, PIN, pinPath, PinShape, Wait } from '../../kit';
import { watchSeen } from '../../kit/okno/watch';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Floor } from './Floor';
import { ICE_BOX, SPLINTERS } from './ice';

/** Ice is ice in every town. */
const ICY = 232;
const SIZE = 132;
/** One pin for one place as long as they can be told apart; in a big town the numbers say it alone. */
const ROW = 36;
const PINS = { few: 22, many: 15 } as const;

export function Missing({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const signedIn = Boolean(useSession()?.me);
  // The team of a venue cannot collect it.
  const asks = !venue.mine && !venue.preview;
  const { data: pins, status } = useQuery('venues.pins', venue.town ? { town: venue.town.id } : {}, { enabled: asks });
  const box = useRef<HTMLButtonElement>(null);
  const got = venue.visits > 0 || venue.my.lastVisitAt !== null;
  const all = useMemo(() => {
    const rank = (pin: { id: string; visited: boolean }) => (pin.id === venue.id ? 1 : pin.visited ? 0 : 2);
    return (pins ?? []).filter((pin) => !pin.listed).map((pin) => (pin.id === venue.id ? { ...pin, visited: got } : pin)).sort((a, b) => rank(a) - rank(b));
  }, [pins, venue.id, got]);
  const shown = all.length > 1;
  useEffect(() => (shown && box.current ? watchSeen(box.current) : undefined), [shown]);
  if (asks && status === 'loading') return <Floor part="missing" edge="ice" paint="soft" hue={ICY}><Wait blocks={[0.76]} /></Floor>;
  if (!asks || !shown) return null;
  const mine = all.filter((one) => one.visited).length;
  const left = all.length - mine;
  return (
    <Floor part="missing" edge="ice" paint="soft" hue={ICY}>
      <button ref={box} type="button" className="l-ice" data-press="" data-got={got || undefined} onPointerDown={() => feel(got ? 'ugiecie' : 'rysa')} onClick={() => router.open({ name: 'guest.map', params: { venueId: venue.id } })}>
        <span className="l-ice-top">
          <span>
            <strong role="heading" aria-level={2}>{t(got ? 'iceGot' : 'iceMissing')}</strong>
            <small>{got ? t('iceGotText') : t('iceText')}</small>
          </span>
          <span className="l-ice-pin"><Okno photo={venue.cover} kind={venue.kind} size={SIZE} />{got ? null : <Ice />}</span>
        </span>
        <span className="l-ice-count">
          {signedIn ? <span><b>{f.number(mine, 0)}</b>{t('iceFound', { count: mine })}</span> : null}
          <span><b>{f.number(signedIn ? left : all.length, 0)}</b>{t('iceLeft', { count: signedIn ? left : all.length })}</span>
        </span>
        {all.length <= ROW ? (
          <span className="l-ice-row" data-few={all.length <= 12 || undefined} aria-hidden="true">
            {all.map((one) => <i key={one.id} data-on={one.visited || undefined} data-here={one.id === venue.id || undefined} {...((one.visited || one.id === venue.id) && barwa(one))}><PinShape size={all.length > 12 ? PINS.many : PINS.few} {...(one.id === venue.id && !one.visited && { frame: 0.2 })} /></i>)}
          </span>
        ) : null}
        <span className="l-ice-map">{venue.town ? f.pick(venue.town.name) : null}<u>{t('iceMap')}</u><Icon name="arrow" size={17} weight={2.3} /></span>
      </button>
    </Floor>
  );
}

function Ice() {
  const id = useId();
  return (
    <svg className="l-ice-panes" viewBox={ICE_BOX} width={SIZE} height={SIZE * PIN} aria-hidden="true">
      <clipPath id={id}><path d={pinPath(100, 100 * PIN)} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {SPLINTERS.map(({ points, x, y, clear }, i) => <polygon key={i} points={points} opacity={1 - clear} style={{ '--x': `${x}px`, '--y': `${y}px`, '--n': i } as CSSProperties} />)}
      </g>
    </svg>
  );
}
