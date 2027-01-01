/** Which capsule the card goes to: one of those that still take things in, or a new one. */
import { useEffect } from 'react';
import { data, isApiError, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Offline, Problem, SheetHead, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { THEME_HUE } from '../rozmowa/look';
import { copy } from './copy';
import './pocztowka.css';

export default function ToCapsule({ close }: SheetProps<'postcard-capsule'>) {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('capsules.list');
  const open = (list.data ?? []).filter(({ state, closesAt }) => state === 'filling' && (!closesAt || Date.parse(closesAt) > data.serverNow()));
  const none = list.data !== undefined && !open.length;
  // Nothing to choose from: one touch less.
  useEffect(() => { if (none) close({ capsuleId: null }); }, [none, close]);
  const choose = (capsuleId: string | null) => { feel('wybor'); close({ capsuleId }); };
  return (
    <div className="pz-choose">
      <SheetHead title={t('toCapsule')} onClose={() => close()} />
      {list.status === 'error' ? (isApiError(list.error, 'offline') ? <Offline onAgain={() => void list.refetch()} /> : <Problem title={t('noCapsule')} onAgain={() => void list.refetch()} />) : !open.length ? <Wait rows={2} /> : (
        <>
          {open.map(({ id, name, theme, opens, closesAt }) => (
            <button key={id} type="button" data-press="" {...barwa(THEME_HUE[theme])} onClick={() => choose(id)}>
              <i><Icon name="clock" size={22} weight={2.4} /></i><span><b>{name}</b><small>{closesAt ? t('closes', { day: f.date(closesAt) }) : opens.on === 'return' ? t('onReturn') : ''}</small></span><Icon name="next" size={18} weight={2.6} />
            </button>
          ))}
          <button type="button" data-press="" data-new="" onClick={() => choose(null)}><i><Icon name="plus" size={22} weight={2.6} /></i><span><b>{t('newCapsule')}</b></span><Icon name="next" size={18} weight={2.6} /></button>
        </>
      )}
    </div>
  );
}
