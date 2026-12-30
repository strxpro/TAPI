import { useMutation, useQuery, useSession } from '../../api';
import type { NotifyPrefs, NotifyTopic } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, feel, Offline, Problem, say, Text, Wait, Word, type Tone } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Enter, Flip, Room, sayWhy, useStanding, useWish } from '../ustawienia/parts';
import { copy } from './copy';
import { usePush } from './push';

const TOPICS = [['bookings', 'teal'], ['social', 'pink'], ['points', 'amber']] as const satisfies readonly (readonly [NotifyTopic, Tone])[];
const START: NotifyPrefs = { bookings: true, points: true, social: true };

export default function Topics({ active }: ScreenProps<'guest.notifications'>) {
  const t = useT(copy);
  const { done, legal } = glossary[useLocale()];
  const session = useSession();
  const me = session?.me;
  const standing = useStanding();
  const prefs = useQuery('inbox.prefs', {}, { enabled: standing === 'ready' });
  const setPrefs = useMutation('inbox.setPrefs');
  const setOffers = useMutation('profile.setOffersConsent');
  const push = usePush(active, standing === 'ready');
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

  const frame = { min: 780, left: t('notify'), onClose: () => router.back() };
  if (standing !== 'ready' && standing !== 'unknown') {
    return (
      <Room {...frame} min={420}>
        <Block tone="lemon" grow={2.4} role="group"><Word heading={1} valign="middle">{t('askTitle')}</Word><Text kind="small">{t('askText')}</Text></Block>
        {standing !== 'blocked' && <Enter grow={1} />}
      </Room>
    );
  }
  if (standing === 'unknown' || prefs.status === 'loading') return <Room {...frame} min={0}><Wait blocks={[1.6, 1.4, 1.4, 1]} /></Room>;
  if (prefs.status === 'error') return <Room {...frame} min={0}>{prefs.error.code === 'offline' ? <Offline onAgain={prefs.refetch} /> : <Problem onAgain={prefs.refetch}>{t('prefsFailed')}</Problem>}</Room>;

  const ask = async () => {
    const answer = await push.ask();
    if (answer !== 'unknown') feel(answer === 'ready' ? 'zgoda' : 'odmowa');
  };
  const silent = push.state === 'browser' || push.state === 'no_push';
  return (
    <Room {...frame} min={push.state === 'ask' || push.state === 'blocked' ? 940 : 780}>
      {push.state === 'ask' && (
        <Block tone="lemon" grow={2.3} role="group" pad="18px 20px 16px">
          <Word heading={2} valign="middle">{t('askTitle')}</Word>
          <Text kind="small" style={{ margin: '8px 0 12px' }}>{t('askText')}</Text>
          <Button size="small" tone="flip" busy={push.busy} onPress={() => void ask()}>{t('ask')}</Button>
        </Block>
      )}
      {push.state === 'blocked' && (
        <Block tone="wine" grow={2.3} role="group" pad="18px 20px 16px">
          <Word heading={2} valign="middle">{t('blockedTitle')}</Word>
          <Text kind="small" style={{ margin: '8px 0 12px' }}>{t('blockedText')}</Text>
          <Button size="small" tone="flip" onPress={() => void phone.settings()}>{t('openSettings')}</Button>
        </Block>
      )}
      {push.state === 'unsent' && (
        <Block tone="lemon" grow={1.2} onPress={() => void ask()} label={`${t('again')}. ${t('offlinePush')}`}>
          <Word valign="middle">{t('again')}</Word>
          <Text kind="small">{t('offlinePush')}</Text>
        </Block>
      )}
      {TOPICS.map(([topic, tone]) => (
        <Flip key={topic} tone={tone} name={t(topic)} value={now[topic]} onChange={(on) => (feel('zatrzask'), wish({ ...now, [topic]: on }))}>
          {now[topic] ? t(`${topic}On`) : t('quiet')}
        </Flip>
      ))}
      <Flip name={t('offers')} label={legal.offersConsent} tone="lemon" value={offers} onChange={(on) => (feel('zatrzask'), wishOffers(on))} grow={1.15}>
        {t('offersOff')}
      </Flip>
      <Text kind="note" style={{ flex: 'none', padding: '6px 16px 2px' }}>{silent ? t(push.state === 'browser' ? 'browser' : 'noPush') : legal.offersConsentNote}</Text>
    </Room>
  );
}
