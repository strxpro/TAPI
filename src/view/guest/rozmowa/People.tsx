/** Friends to choose from: faces, not a list, because that is how people remember people. */
import { useState } from 'react';
import type { Id } from '../../api/contract';
import { useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { SearchField, Wait } from '../../kit';
import { copy } from './copy';
import { Trouble } from './parts';
import { Heads } from './Tray';

const bare = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').toLocaleLowerCase();

export function FriendPick({ chosen, onToggle, without = [] }: { chosen: ReadonlySet<Id>; onToggle(id: Id): void; /** Already inside. */ without?: readonly Id[] }) {
  const t = useT(copy);
  const friends = useQuery('friends.list');
  const [typed, setTyped] = useState('');
  if (friends.status === 'loading') return <Wait blocks={[1]} />;
  if (friends.status === 'error') return <Trouble error={friends.error} onAgain={() => void friends.refetch()} />;
  const all = friends.data.filter(({ id }) => !without.includes(id));
  const some = all.filter(({ name }) => bare(name).includes(bare(typed.trim())));
  if (!all.length) return <p className="t-note">{t('noFriends')}</p>;
  return (
    <>
      {all.length > 8 ? <SearchField label={t('findPeople')} clearLabel={t('close')} value={typed} onChange={setTyped} autoComplete="off" /> : null}
      <Heads people={some} on={(id) => chosen.has(id)} onToggle={onToggle} />
      {some.length ? null : <p className="t-note">{t('nothingFound')}</p>}
    </>
  );
}
export const toggled = (set: ReadonlySet<Id>, id: Id): Set<Id> => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};
