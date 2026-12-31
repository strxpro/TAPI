import { useRef } from 'react';
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { PageHead, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import Card from './News';

/** Where „Zobacz wszystkie” and a push without a place of its own lead. */
export default function Inbox({ entryKey, active }: ScreenProps<'guest.inbox'>) {
  const t = useT(copy);
  const session = useSession();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen onClose={() => void router.back()} scroll scrollRef={box}>
      <PageHead bar={false} title={t('inbox')} />
      {session ? <Card session={session} active={active} close={() => {}} /> : <Wait rows={6} />}
    </Screen>
  );
}
