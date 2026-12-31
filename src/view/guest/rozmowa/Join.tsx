/** An opened link to a crew. Who invites, how many are inside, one button. Whoever is already in lands in the conversation. */
import { requireSession, isApiError, useMutation, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, Wait } from '../../kit';
import { router } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { hueOf, Odmowa, Trouble, ZnakRozmowy } from './parts';
import './talk.css';

export default function Join({ params: { code }, entryKey }: ScreenProps<'guest.talk-join'>) {
  const t = useT(copy);
  const link = useQuery('talks.preview', { code });
  const join = useMutation('talks.join', { reason: 'crew', onSuccess: () => feel('zgoda') });
  useLight(entryKey, link.data ? hueOf(link.data.theme) : null);
  const go = async () => {
    const done = await requireSession(() => join.run({ code }), 'crew');
    if (done?.ok) router.replace('guest.talk', { talkId: done.value.id });
  };
  const bad = isApiError(link.error, 'not_found') || isApiError(link.error, 'expired');
  return (
    <div className="t-room" {...(link.data && barwa(hueOf(link.data.theme)))}>
      <section className="k-screen t-page t-join">
        <header className="t-head"><button type="button" className="t-circle" data-press="" aria-label={t('back')} onClick={() => { feel('dotyk'); void router.back(); }}><Icon name="back" size={21} weight={2.5} /></button></header>
        {link.status === 'loading' ? <Wait blocks={[2, 0.6]} /> : link.status === 'error' ? (bad ? <Empty icon="share" title={t('badLink')} next={{ name: t('toCrew'), onPress: () => router.select('guest.crew') }}>{t('badLinkText')}</Empty> : <Trouble error={link.error} onAgain={() => void link.refetch()} />) : (
          <>
            <div className="t-door">
              <ZnakRozmowy talk={{ kind: 'crew', name: link.data.name, theme: link.data.theme, sign: link.data.sign }} size={168} />
              <p>{t('joinTitle', { host: link.data.host })}</p>
              <h1 data-long={link.data.name.length > 13 || undefined}>{link.data.name}</h1>
              <p>{t('joinText', { count: link.data.members })}</p>
            </div>
            <Odmowa error={join.error} />
            <Button busy={join.busy} onPress={() => void go()}>{t('join')}</Button>
          </>
        )}
      </section>
    </div>
  );
}
