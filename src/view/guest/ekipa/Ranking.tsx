import { PageHead, Screen } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useT } from '../../i18n/core';
import { copy } from './copy';
import { Ranks } from './Ranks';

export default function Ranking(_: ScreenProps<'guest.ranking'>) {
  const t = useT(copy);
  return (
    <Screen left=" " onClose={() => router.back()} scroll>
      <PageHead bar={false} title={t('ranking')} />
      <Ranks />
    </Screen>
  );
}
