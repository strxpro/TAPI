import { useRef } from 'react';
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, PageHead, Screen, Wait } from '../../kit';
import { gate, router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Details, Going } from '../ja/Details';
import { copy } from './copy';
import { Group, Row } from './parts';
import { End } from './Settings';

export default function Account({ entryKey }: ScreenProps<'guest.account'>) {
  const t = useT(copy);
  const session = useSession();
  const me = session?.me;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('account')} {...(me && { sub: t('accountText') })} />
      {!session ? <Wait blocks={[1.4, 0.6, 0.6]} /> : !me ? <Button onPress={() => void gate.ask('account')}>{t('signIn')}</Button> : (
        <>
          {me.deletion ? <Going deletion={me.deletion} /> : null}
          <Details me={me} />
          <Group><Row sub={t('privacyText')} onPress={(press) => router.push('guest.privacy', {}, press)}>{t('privacy')}</Row></Group>
          {me.deletion ? null : <div className="u-end"><End /></div>}
        </>
      )}
    </Screen>
  );
}
