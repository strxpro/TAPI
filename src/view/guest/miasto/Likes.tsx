/** What somebody likes: asked once, shown afterwards with a way to change it and to be told about news. */
import { useMutation, useQuery, useSession } from '../../api';
import { INTERESTS } from '../../config/business';
import { notify } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, say } from '../../kit';
import { router } from '../../shell/app';
import { words } from './words';

export function Likes() {
  const t = useT(words);
  const f = useFormat();
  const interests = useSession()?.me?.interests ?? [];
  const prefs = useQuery('inbox.prefs', {}, { enabled: interests.length > 0 });
  const set = useMutation('inbox.setPrefs', { reason: 'save' });
  const on = prefs.data?.discover === true;
  const tell = async () => {
    if (set.busy) return;
    if (!on) {
      const allowed = (await notify.permission().catch(() => 'denied')) === 'granted' || (await notify.ask().catch(() => 'denied')) === 'granted';
      if (!allowed) return void say(t('tellOff'), { urgent: true });
    }
    const done = await set.run({ discover: !on });
    if (!done.ok) return;
    feel(on ? 'cofnij' : 'zatrzask');
    if (!on) say(t('tellText'));
  };
  const list = interests.map((id) => f.pick(INTERESTS[id].name).toLowerCase()).join(', ');
  return (
    <>
      <button type="button" className="od-line" data-press="" onClick={() => { feel('dotyk'); router.push('guest.interests'); }}><Icon name="star" size={19} /><span>{list ? t('yourKinds', { list }) : t('interests')}</span><b>{t(list ? 'change' : 'choose')}</b></button>
      {list && prefs.status === 'ready' ? <button type="button" className="od-line" role="switch" aria-checked={on} aria-busy={set.busy || undefined} data-press="" onClick={() => void tell()}><Icon name={on ? 'check' : 'bell'} size={19} /><span>{t(on ? 'telling' : 'tell')}</span></button> : null}
    </>
  );
}
