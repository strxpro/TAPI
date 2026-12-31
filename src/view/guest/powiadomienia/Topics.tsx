/** What may arrive on the phone. The same rows as in the settings, on a screen of its own. */
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { PageHead, Screen, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Outside } from '../ja/parts';
import { NotifyRows } from '../ustawienia/Notify';
import { copy } from './copy';

export default function Topics({ active }: ScreenProps<'guest.notifications'>) {
  const t = useT(copy);
  const session = useSession();
  return (
    <Screen onClose={() => void router.back()} scroll>
      <PageHead bar={false} title={t('topics')} />
      {!session ? <Wait rows={5} /> : session.me ? <NotifyRows active={active} /> : <Outside session={session} title={t('askTitle')} text={t('askText')} />}
    </Screen>
  );
}
