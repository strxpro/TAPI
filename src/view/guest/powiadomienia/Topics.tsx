/** What may arrive on the phone. The same card as in the settings, on a screen of its own. */
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { PageHead, Screen } from '../../kit';
import { gate, router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Calm } from '../nagrody/Calm';
import { NotifyRows } from '../ustawienia/Notify';
import { copy } from './copy';

export default function Topics({ active }: ScreenProps<'guest.notifications'>) {
  const t = useT(copy);
  const session = useSession();
  return (
    <Screen onClose={() => void router.back()} scroll>
      <PageHead bar={false} title={t('topics')} />
      {session && !session.me
        ? <Calm icon="bell" title={t('askTitle')} next={{ name: t('signIn'), onPress: () => void gate.ask('account') }}>{t('askText')}</Calm>
        : <NotifyRows active={active} />}
    </Screen>
  );
}
