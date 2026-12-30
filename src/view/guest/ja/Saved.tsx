import { useRef } from 'react';
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Empty, PageHead, Screen, Wait } from '../../kit';
import { gate, router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { SavedPart } from './SavedPart';

export default function Saved({ entryKey }: ScreenProps<'guest.saved'>) {
  const t = useT(copy);
  const session = useSession();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('saved')} />
      {!session ? <Wait rows={4} /> : session.me ? <SavedPart me={session.me} /> : <Empty title={t('savedTitle')} next={{ name: t('signIn'), onPress: () => void gate.ask('save') }}>{t('savedStranger')}</Empty>}
    </Screen>
  );
}
