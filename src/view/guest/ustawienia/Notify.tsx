/** What may arrive on the phone, by topic, with the phone's own permission on top. */
import { useMutation, useQuery, useSession } from '../../api';
import type { NotifyPrefs, NotifyTopic } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, say, Stepper, type IconName } from '../../kit';
import { barwa } from '../../theme';
import { usePush } from '../powiadomienia/push';
import { copy } from './copy';
import { Group, Live, Row, sayWhy, useStanding, useWish } from './parts';

const TOPICS = [
  ['bookings', 'nBookings', 'nBookingsText', 'calendar', 'hop'], ['social', 'nSocial', 'nSocialText', 'chat', 'hop'], ['points', 'nPoints', 'nPointsText', 'coin', 'turn'],
  ['follows', 'nFollows', 'nFollowsText', 'bell', 'swing'], ['discover', 'nDiscover', 'nDiscoverText', 'spark', 'turn'], ['news', 'nNews', 'nNewsText', 'flag', 'swing'],
] as const satisfies readonly (readonly [NotifyTopic, string, string, IconName, 'hop' | 'turn' | 'swing'])[];
const START: NotifyPrefs = { bookings: true, points: true, social: true, follows: true, discover: false, news: false };
/** Whole hours, round and round the clock. */
const at = (hour: number) => `${String((hour + 24) % 24).padStart(2, '0')}:00`;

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
    <Group {...(title && { title, hue: 325 as const, part: 'notify' as const })} note={<>{silent ? `${silent} ` : ''}{legal.offersConsentNote}</>}>
      {push.state === 'ask' || push.state === 'unsent' ? (
        <div className="u-box u-ask-field" {...barwa(78)}>
          <b>{t('nAsk')}</b>
          <p>{t(push.state === 'ask' ? 'nAskText' : 'nUnsent')}</p>
          <Button size="small" busy={push.busy} onPress={() => void ask()}>{push.state === 'ask' ? t('nTurnOn') : buttons.retry}</Button>
        </div>
      ) : null}
      {push.state === 'blocked' ? (
        <div className="u-box u-ask-field" {...barwa(37)}>
          <b>{t('nBlocked')}</b>
          <p>{t('nBlockedText')}</p>
          <Button size="small" look="ink" onPress={() => void phone.settings()}>{buttons.openSettings}</Button>
        </div>
      ) : null}
      {prefs.status === 'error' ? <Row sub={t('nAgain')} onPress={prefs.refetch}>{t('nFailed')}</Row> : TOPICS.map(([topic, name, text, icon, move]) => (
        <Live key={topic} icon={icon} move={move} sub={t(text)} value={now[topic] ?? START[topic] ?? false} disabled={waits} onChange={(on) => wish({ ...now, [topic]: on })}>{t(name)}</Live>
      ))}
      <Night ready={ready} />
      <Live icon="tag" move="swing" sub={legal.offersConsent} value={offers} onChange={wishOffers}>{t('nOffers')}</Live>
    </Group>
  );
}

/** Hours when messages from friends do not ring. Answers from venues still do: a table for tonight cannot wait. */
function Night({ ready }: { ready: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const night = useQuery('talks.night', {}, { enabled: ready });
  const set = useMutation('talks.setNight');
  const [now, wish] = useWish(night.data ?? { on: false, from: '22:00', to: '08:00' }, async (next) => {
    const answer = await set.run(next);
    if (!answer.ok) sayWhy(answer.error);
    return answer.ok;
  });
  if (!night.data) return null;
  const pick = (key: 'from' | 'to') => (
    <div><b>{t(key === 'from' ? 'nightFrom' : 'nightTo')}</b><Stepper label={t(key === 'from' ? 'nightFrom' : 'nightTo')} value={Number(now[key].slice(0, 2))} min={-1} max={24} text={f.time(now[key])} onChange={(hour) => wish({ ...now, [key]: at(hour) })} /></div>
  );
  return (
    <>
      <Live icon="moon" move="turn" sub={now.on ? t('nightOn', { from: f.time(now.from), to: f.time(now.to) }) : t('nightOff')} value={now.on} onChange={(on) => wish({ ...now, on })}>{t('night')}</Live>
      {now.on ? <div className="u-night k-quick">{pick('from')}{pick('to')}</div> : null}
    </>
  );
}
