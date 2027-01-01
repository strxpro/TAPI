/** The one „+” of „Znajomi”. It begins with people: one is a conversation, several are a group, and the first circle adds somebody new. */
import { useState, type ReactNode } from 'react';
import { data, useQuery } from '../../api';
import type { Id } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, SearchField, SheetHead, useAct } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { Shell } from '../kapsula/Shell';
import { ZnakRozmowy } from '../rozmowa/parts';
import { toggled } from '../rozmowa/People';
import { Heads } from '../rozmowa/Tray';
import { newEvening } from './evening';
import { bare, writeTo } from './go';
import { firstName } from './parts';
import { KIND } from './part';
import { words } from './words';
import '../kapsula/kapsula.css';
import '../rozmowa/talk.css';
import './ekipa.css';

/** Three rows of faces, with the circle that adds. With more people there is a field for a name. */
const SEEN = 11;

export default function StartSheet({ close }: SheetProps<'crew-start'>) {
  const t = useT(words);
  const friends = useQuery('friends.list').data ?? [];
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set());
  const [typed, setTyped] = useState('');
  const [whole, setWhole] = useState(false);
  const word = bare(typed);
  const all = [...friends].sort((a, b) => a.name.localeCompare(b.name));
  const found = word ? all.filter(({ name, handle }) => bare(name).includes(word) || (handle ?? '').includes(word)) : all;
  const shown = word || whole ? found : found.slice(0, all.length > SEEN ? SEEN - 1 : SEEN);
  const one = chosen.size === 1 ? friends.find(({ id }) => chosen.has(id)) : undefined;
  const begin = useAct(async () => {
    if (!one) {
      close();
      const made = await sheets.ask('talk-new', { personIds: [...chosen] });
      if (made) router.push('guest.talk', { talkId: made.talkId });
      return false;
    }
    const pair = await data.write('talks.openPair', { personId: one.id }, { reason: 'crew' });
    if (pair.ok) { close(); void writeTo(one.id, pair.value.id); }
    return pair;
  });
  const leave = (run: () => void) => () => { feel('dotyk'); close(); run(); };
  const extra = (sign: ReactNode, name: string, text: string, hue: number, run: () => void) => (
    <button type="button" className="zn-extra" data-press="" {...barwa(hue)} onClick={leave(run)}>{sign}<b>{name}</b><small>{text}</small></button>
  );
  return (
    <div className="zn-startsheet">
      <SheetHead title={t('startTitle')} sub={all.length > 1 ? t('startText') : undefined} onClose={() => close()} />
      {all.length > SEEN ? <SearchField label={t('find')} placeholder={t('findHint')} clearLabel={t('clear')} value={typed} onChange={setTyped} autoComplete="off" autoCapitalize="none" enterKeyHint="search" /> : null}
      <Heads people={shown} on={(id) => chosen.has(id)} onToggle={(id) => setChosen(toggled(chosen, id))}
        first={word ? null : <button type="button" data-press="" data-add="" {...barwa(5)} onClick={leave(() => sheets.open('crew-invite', { kind: 'friend' }))}><span><i><Icon name="plus" size={25} weight={2.8} /></i></span><b>{t('addPerson')}</b></button>} />
      {word && !found.length ? <p className="zn-none">{t('nobodyHere', { word: typed.trim() })}</p> : null}
      {shown.length < found.length ? <Button look="soft" onPress={() => { feel('rosnie'); setWhole(true); }}>{t('showEveryone', { count: all.length })}</Button> : null}
      {word ? null : (
        // With somebody chosen they only step back: the sheet keeps its height, so the next face is still where it was.
        <div className="zn-two" data-away={chosen.size > 0 || undefined}>
          {extra(<ZnakRozmowy talk={{ kind: 'evening', name: '', theme: 'sky' }} size={40} />, t('evening'), t('eveningText'), KIND.evening, () => void newEvening())}
          {extra(<Shell size={38} part={0} />, t('capsule'), t('capsuleText'), KIND.capsule, () => void router.push('guest.capsule-new', {}))}
        </div>
      )}
      {chosen.size ? <div className="sheet-foot"><Button icon={one ? 'chat' : 'people'} act={begin}>{one ? t('writeTo', { name: firstName(one.name) }) : t('foundOf', { count: chosen.size })}</Button></div> : null}
    </div>
  );
}
