import { useRef } from 'react';
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { PageHead, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import KeptCard from './Kept';

export default function Saved({ entryKey, active }: ScreenProps<'guest.saved'>) {
  const t = useT(copy);
  const session = useSession();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('saved')} />
      {session ? <KeptCard session={session} active={active} close={() => router.back()} /> : <Wait rows={4} />}
    </Screen>
  );
}
