import { data, useProblem } from '../../api';
import { isApiError, type VenueCard } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Screen, Stack, Text, toneFor, Word } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';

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
  const said = ((): { big: string; why: string; next?: { name: string; onPress(): void } } => {
    const retry = { name: t('retry'), onPress: onRetry };
    if (isApiError(error, 'too_soon')) return { big: f.time(error.details.nextAt), why: t('again', { when: f.moment(error.details.nextAt, { now }) }) };
    if (isApiError(error, 'closed')) return { big: t('closed'), why: t('closedWhy') };
    if (isApiError(error, 'not_found')) return { big: t('unknownBig'), why: t('unknownWhy'), next: { name: t('typeIt'), onPress: onType } };
    if (isApiError(error, 'limit') && error.details.what === 'taps') return { big: t('full', { count: error.details.max }), why: problem?.body ?? '' };
    if (isApiError(error, 'limit') && error.details.retryAt) return { big: f.time(error.details.retryAt), why: problem?.title ?? '' };
    if (isApiError(error, 'offline')) return { big: t('offline'), why: t('offlineWhy'), next: retry };
    if (isApiError(error, 'not_allowed')) {
      const { reason } = error.details;
      if (reason === 'off') return { big: t('off'), why: t('offWhy') };
      if (reason === 'too_far') return { big: problem?.title ?? '', why: problem?.body ?? '', next: retry };
      if (reason === 'blocked') return { big: problem?.title ?? '', why: problem?.body ?? '', next: { name: buttons.next, onPress: () => router.open({ name: 'guest.help', params: {} }, { tab: 'guest.me' }) } };
    }
    return { big: t('failed'), why: problem?.body ?? '', next: retry };
  })();
  return (
    <Screen onClose={onClose} left={venue ? undefined : ' '}>
      <Stack>
        <Block tone="active" grow={2.4} pad="26px 22px 24px" role="alert">
          <Word heading={1} valign="middle" tall style={{ marginBottom: 16 }}>{said.big}</Word>
          <Text>{said.why}</Text>
        </Block>
        {venue ? (
          <Block tone={toneFor(venue.id)} grow={1.2} morph={`venue-${venue.id}`} pad="20px 22px 20px" onPress={(press) => router.push('guest.venue', { venueId: venue.id }, press)}>
            <Word valign="middle">{venue.name}</Word>
            <Text kind="small">{f.open(venue.open, { now })}</Text>
          </Block>
        ) : null}
        {said.next ? <Button tone="action" busy={busy} onPress={said.next.onPress}>{said.next.name}</Button> : null}
      </Stack>
    </Screen>
  );
}
