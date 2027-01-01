import { useMutation, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { Item, List, SheetHead, SwitchRow } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Odmowa, useWords } from '../rozmowa/parts';
import { copy } from './copy';
import './relacje.css';

export default function More({ params: { momentId, personId, name }, close }: SheetProps<'moment-more'>) {
  const t = useT(copy);
  const g = useWords();
  const hidden = useQuery('moments.hidden').data?.some(({ id }) => id === personId) ?? false;
  const hide = useMutation('moments.setHidden', {
    optimistic: (change, { hidden: on }) => change('moments.hidden', (list) => (on ? [...list, { id: personId, name, avatar: null }] : list.filter(({ id }) => id !== personId))),
  });
  return (
    <div className="re-sheet">
      <SheetHead title={name} onClose={() => close()} />
      <List label={name}><Item icon="user" onPress={() => { close(); router.push('guest.friend', { personId }); }}>{t('page')}</Item></List>
      <SwitchRow icon="eye" sub={t('hideMineText')} value={hidden} disabled={hide.busy} onChange={(on) => void hide.run({ personId, hidden: on })}>{t('hideMine')}</SwitchRow>
      <Odmowa error={hide.error} />
      <List label={g.buttons.report}><Item icon="flag" arrow={false} onPress={() => sheets.open('report-social', { target: 'moment', targetId: momentId })}>{g.buttons.report}</Item></List>
    </div>
  );
}
