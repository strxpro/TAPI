import { data, useProblem } from '../../api';
import { isApiError, type VenueCard } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Icon, Screen, type IconName } from '../../kit';
import { router } from '../../shell/app';
import { VenueLine } from '../miasto/rows';
import { copy } from './copy';
import { Night } from './Night';

interface Props {
  error: unknown;
  venue: VenueCard | null;
  busy: boolean;
  onRetry(): void;
  onType(): void;
  onClose(): void;
}

/** No points this time: one big word, one honest sentence, the venue is still there to open. */
export function Refusal({ error, venue, busy, onRetry, onType, onClose }: Props) {
  const t = useT(copy);
  const f = useFormat();
  const buttons = glossary[useLocale()].buttons;
  const now = data.serverNow();
  const problem = useProblem(error, now);
  const said = ((): { icon?: IconName; big: string; why: string; next?: { name: string; onPress(): void } } => {
    const retry = { name: t('retry'), onPress: onRetry };
    if (isApiError(error, 'too_soon')) return { icon: 'clock', big: f.time(error.details.nextAt), why: t('again', { when: f.moment(error.details.nextAt, { now }) }) };
    if (isApiError(error, 'closed')) return { icon: 'clock', big: t('closed'), why: t('closedWhy') };
    if (isApiError(error, 'not_found')) return { icon: 'qr', big: t('unknownBig'), why: t('unknownWhy'), next: { name: t('typeIt'), onPress: onType } };
    if (isApiError(error, 'limit') && error.details.what === 'taps') return { big: t('full', { count: error.details.max }), why: problem?.body ?? '' };
    if (isApiError(error, 'limit') && error.details.retryAt) return { icon: 'clock', big: f.time(error.details.retryAt), why: problem?.title ?? '' };
    if (isApiError(error, 'offline')) return { icon: 'offline', big: t('offline'), why: t('offlineWhy'), next: retry };
    if (isApiError(error, 'not_allowed')) {
      const { reason } = error.details;
      if (reason === 'off') return { big: t('off'), why: t('offWhy') };
      if (reason === 'too_far') return { big: problem?.title ?? '', why: problem?.body ?? '', next: retry };
      if (reason === 'blocked') return { big: problem?.title ?? '', why: problem?.body ?? '', next: { name: buttons.next, onPress: () => router.open({ name: 'guest.help', params: {} }, { tab: 'guest.me' }) } };
    }
    return { big: t('failed'), why: problem?.body ?? '', next: retry };
  })();
  return (
    <Night>
      <Screen onClose={onClose}>
        <div className="tap-mid" role="alert">
          <span className="tap-coin" data-quiet=""><Icon name={said.icon ?? 'info'} size={36} weight={1.6} /></span>
          <h1>{said.big}</h1>
          <p>{said.why}</p>
        </div>
        {venue ? <VenueLine venue={venue} /> : null}
        {said.next ? <Button busy={busy} onPress={said.next.onPress}>{said.next.name}</Button> : null}
      </Screen>
    </Night>
  );
}
