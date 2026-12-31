import { useState } from 'react';
import { data, useProblem } from '../../api';
import { isApiError, type VenueCard } from '../../api/contract';
import { TAP } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Icon, Line, Nazwa, Okno, PodpisLokalu, type IconName } from '../../kit';
import { clamp } from '../../motion';
import { router, sheets } from '../../shell/app';
import { PinDots } from '../nagrody/PinDots';
import { copy } from './copy';
import { Black, SCAN_HUE, sizes, Stage } from './Stage';

interface Props {
  error: unknown;
  venue: VenueCard | null;
  busy: boolean;
  onRetry(): void;
  onType(): void;
  onClose(): void;
}
interface Said {
  icon?: IconName;
  big: string;
  why: string;
  next?: { name: string; onPress(): void };
  /** How much of the waiting is already behind: the ring of dots shows it. */
  waited?: number;
  /** The points can wait, the place is still there to look at. */
  visit?: boolean;
}

/** No points this time: one big word, one honest sentence, and a way on. */
export function Refusal({ error, venue, busy, onRetry, onType, onClose }: Props) {
  const t = useT(copy);
  const f = useFormat();
  const buttons = glossary[useLocale()].buttons;
  const now = data.serverNow();
  const problem = useProblem(error, now);
  const [{ pin, big }] = useState(sizes);
  const said = ((): Said => {
    const retry = { name: t('retry'), onPress: onRetry };
    if (isApiError(error, 'too_soon')) {
      const { nextAt } = error.details;
      return { big: f.time(nextAt), why: t('again', { when: f.moment(nextAt, { now }) }), waited: clamp(1 - (Date.parse(nextAt) - now) / (TAP.againAfterHours * 3_600_000), 0, 1), visit: true };
    }
    if (isApiError(error, 'closed')) {
      const opens = venue?.open.opensAt;
      return { big: t('closed'), why: `${opens ? `${t('opens', { when: f.moment(opens, { now }) })} ` : ''}${t('closedWhy')}`, visit: true };
    }
    if (isApiError(error, 'not_found')) return { icon: 'qr', big: t('unknownBig'), why: t('unknownWhy'), next: { name: t('typeIt'), onPress: onType } };
    if (isApiError(error, 'limit') && error.details.what === 'taps') return { big: t('full', { count: error.details.max }), why: problem?.body ?? '', visit: true };
    if (isApiError(error, 'limit') && error.details.retryAt) return { icon: 'clock', big: f.time(error.details.retryAt), why: problem?.title ?? '' };
    if (isApiError(error, 'offline')) return { icon: 'offline', big: t('offline'), why: t('offlineWhy'), next: retry };
    if (isApiError(error, 'not_allowed')) {
      const { reason } = error.details;
      if (reason === 'off') return { big: t('off'), why: t('offWhy'), visit: true };
      if (reason === 'too_far') return { big: problem?.title ?? '', why: problem?.body ?? '', next: retry };
      if (reason === 'blocked') return { big: problem?.title ?? '', why: problem?.body ?? '', next: { name: buttons.next, onPress: () => router.open({ name: 'guest.help', params: {} }, { tab: 'guest.me' }) } };
    }
    return { big: t('failed'), why: problem?.body ?? '', next: retry };
  })();
  const { next } = said;
  const place = said.visit ? venue : null;
  return (
    <Stage
      hue={venue ?? SCAN_HUE} onClose={onClose} head={venue ? <PodpisLokalu venue={venue} size={44} /> : null}
      sheet={next || place ? (
        <>
          {next ? <Button busy={busy} onPress={next.onPress}>{next.name}</Button> : null}
          {place ? <Button look={next ? 'soft' : 'main'} onPress={() => router.replace('guest.venue', { venueId: place.id })}>{t('look')}</Button> : null}
          {place ? (
            <Line>
              <Button look="soft" icon="menu" onPress={() => router.push('guest.menu', { venueId: place.id })}>{t('menu')}</Button>
              {place.takesBookings ? <Button look="soft" icon="calendar" onPress={() => void sheets.ask('book', { venueId: place.id }).then((booked) => booked && router.push('guest.booking', { bookingId: booked.bookingId }))}>{t('table')}</Button> : null}
            </Line>
          ) : null}
        </>
      ) : null}
    >
      <PinDots size={pin} part={said.waited ?? 0} from={0}>
        {place ? <Okno size={pin} cut={null} photo={place.cover} kind={place.kind} hue={place} /> : <Black size={pin}><Icon name={said.icon ?? 'info'} size={pin * 0.34} weight={1.7} /></Black>}
      </PinDots>
      <div className="sk-says" role="alert">
        <Nazwa as="h1" max={big * 0.8} lines={2}>{said.big}</Nazwa>
        <p className="sk-lead">{said.why}</p>
      </div>
    </Stage>
  );
}
