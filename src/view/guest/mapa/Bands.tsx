/** The list from the nearest on: visiting cards laid one over the other, each in the colour of its place, how far it is at the end. */
import { minutesOnFoot } from '../../api';
import type { EventCard, VenuePin } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, Icon, pressOf, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { openEvent } from '../miasto/known';
import { copy } from './copy';
import { isShut, stars } from './places';

/** Farther than this nobody walks: only the distance is said. */
const WALK_MIN = 40;

export function Bands({ pins, awayOf }: { pins: readonly VenuePin[]; /** Metres from the guest, `null` when nobody knows. */ awayOf(pin: VenuePin): number | null }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  return (
    <ul className="bands" aria-label={t('places')}>
      {pins.map((pin) => {
        const metres = awayOf(pin);
        const minutes = metres === null ? null : minutesOnFoot(metres);
        const walk = minutes !== null && minutes <= WALK_MIN;
        const state = f.state(pin);
        const rating = pin.rating ? stars(pin.rating, f.locale) : null;
        return (
          <li key={pin.id} data-morph={`venue-${pin.id}`} data-closed={isShut(pin) || undefined} {...barwa(pin)}>
            <button
              type="button" data-press=""
              aria-label={[pin.name, w.venueKinds[pin.kind], state, rating && `★ ${rating}`, metres === null ? null : f.distance(metres), pin.visited ? t('visited') : null, pin.sponsored ? t('ad') : null, pin.sample ? t('example') : null].filter(Boolean).join(', ')}
              onPointerDown={() => feel('ugiecie')}
              onClick={(event) => router.push('guest.venue', { venueId: pin.id }, pressOf(event, event.currentTarget.parentElement ?? event.currentTarget, `venue-${pin.id}`))}
            >
              <ZnakLokalu venue={pin} size={52} />
              <span className="band-say">
                <b data-share="name">{pin.name}</b>
                <small>{pin.visited ? <Icon name="check" size={14} weight={3} /> : null}{[w.venueKinds[pin.kind], pin.open ? null : state, rating && `★\u00a0${rating}`].filter(Boolean).join(' · ')}{pin.sponsored ? <i>{t('ad')}</i> : null}{pin.sample ? <i data-mine="">{t('example')}</i> : null}</small>
              </span>
              {metres === null ? <Icon name="next" size={20} weight={2.6} /> : <span className="band-far"><b>{walk ? f.duration(minutes) : f.distance(metres)}</b>{walk ? <small>{f.distance(metres)}</small> : null}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function EventBands({ events }: { events: readonly EventCard[] }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <ul className="bands" aria-label={t('events')}>
      {events.map((one, i) => (
        <li key={one.id} data-morph={`event-${one.id}`} data-like={i > 0 && one.venue?.id === events[i - 1]?.venue?.id || undefined} {...barwa(one.venue ?? 'culture')}>
          <button type="button" data-press="" onPointerDown={() => feel('ugiecie')} onClick={(event) => openEvent(one)(pressOf(event, event.currentTarget.parentElement ?? event.currentTarget, `event-${one.id}`))}>
            {one.venue ? <ZnakLokalu venue={one.venue} size={52} /> : <span className="band-day"><Icon name="calendar" size={26} weight={2} /></span>}
            <span className="band-say"><b data-share="name">{f.pick(one.title)}</b><small>{one.place.name}</small></span>
            <span className="band-far"><b>{f.time(one.startsAt)}</b><small>{f.day(one.startsAt)}</small></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
