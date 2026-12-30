/** What may arrive on the phone, by topic, with the phone's own permission on top. */
import { useMutation, useQuery, useSession } from '../../api';
import type { NotifyPrefs, NotifyTopic } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, say, SwitchRow } from '../../kit';
import { usePush } from '../powiadomienia/push';
import { copy } from './copy';
import { Group, Row, sayWhy, useStanding, useWish } from './parts';

const TOPICS = [['bookings', 'nBookings', 'nBookingsText'], ['social', 'nSocial', 'nSocialText'], ['points', 'nPoints', 'nPointsText']] as const satisfies readonly (readonly [NotifyTopic, string, string])[];
const START: NotifyPrefs = { bookings: true, points: true, social: true };

export function NotifyRows({ active, title }: { active: boolean; title?: string }) {
  const t = useT(copy);
  const { done, legal, buttons } = glossary[useLocale()];
  const me = useSession()?.me;
  const ready = useStanding() === 'ready';
  const prefs = useQuery('inbox.prefs', {}, { enabled: ready });
  const setPrefs = useMutation('inbox.setPrefs');
  const setOffers = useMutation('profile.setOffersConsent');
  const push = usePush(active, ready);
  const [now, wish] = useWish(prefs.data ?? START, async (next) => {
    const answer = await setPrefs.run(next);
    if (!answer.ok) sayWhy(answer.error);
    return answer.ok;
  });
  const [offers, wishOffers] = useWish(me?.offersConsent ?? false, async (granted) => {
    const answer = await setOffers.run({ granted });
    if (answer.ok) say(granted ? done.consentOn : done.consentOff);
    else sayWhy(answer.error);
    return answer.ok;
  });
  const ask = async () => {
    const answer = await push.ask();
    if (answer !== 'unknown') feel(answer === 'ready' ? 'zgoda' : 'odmowa');
  };
  const silent = push.state === 'browser' ? t('nBrowser') : push.state === 'no_push' ? t('nNoPush') : null;
  const waits = prefs.status !== 'ready';
  return (
    <Group {...(title && { title })} note={<>{silent ? `${silent} ` : ''}{legal.offersConsentNote}</>}>
      {push.state === 'ask' || push.state === 'unsent' ? (
        <div className="u-box">
          <b>{t('nAsk')}</b>
          <p>{t(push.state === 'ask' ? 'nAskText' : 'nUnsent')}</p>
          <Button size="small" busy={push.busy} onPress={() => void ask()}>{push.state === 'ask' ? t('nTurnOn') : buttons.retry}</Button>
        </div>
      ) : null}
      {push.state === 'blocked' ? (
        <div className="u-box">
          <b>{t('nBlocked')}</b>
          <p>{t('nBlockedText')}</p>
          <Button size="small" look="ink" onPress={() => void phone.settings()}>{buttons.openSettings}</Button>
        </div>
      ) : null}
      {prefs.status === 'error' ? <Row sub={t('nAgain')} onPress={prefs.refetch}>{t('nFailed')}</Row> : TOPICS.map(([topic, name, text]) => (
        <SwitchRow key={topic} sub={t(text)} value={now[topic]} disabled={waits} onChange={(on) => wish({ ...now, [topic]: on })}>{t(name)}</SwitchRow>
      ))}
      <SwitchRow sub={legal.offersConsent} value={offers} onChange={wishOffers}>{t('nOffers')}</SwitchRow>
    </Group>
  );
}
