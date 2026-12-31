import { useRef } from 'react';
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { PageHead, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import Card from './Card';
import { copy } from './copy';

/** The card of the panel on a screen of its own, for links and for the way back. */
export default function Settings({ entryKey, active }: ScreenProps<'guest.settings'>) {
  const t = useT(copy);
  const session = useSession();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('settings')} />
      {session ? <Card session={session} active={active} close={() => router.back()} /> : <Wait rows={6} />}
    </Screen>
  );
}
