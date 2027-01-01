/** The one „+” of the conversations. First the people themselves, then what can be started with several of them. */
import type { ReactNode } from 'react';
import { data, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { feel, Icon, Person, SheetHead, useAct } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import type { Friend } from '../../api/contract';
import { barwa } from '../../theme';
import { Shell } from '../kapsula/Shell';
import { ZnakRozmowy } from '../rozmowa/parts';
import { newEvening } from './evening';
import { writeTo } from './go';
import { firstName } from './parts';
import { KIND } from './part';
import { words } from './words';
import '../kapsula/kapsula.css';
import '../rozmowa/talk.css';
import './ekipa.css';

async function newCrew(): Promise<void> {
  const made = await sheets.ask('talk-new', {});
  if (made) router.push('guest.talk', { talkId: made.talkId });
}

export default function StartSheet({ close }: SheetProps<'crew-start'>) {
  const t = useT(words);
  const friends = useQuery('friends.list').data;
  const leave = (run: () => void) => () => { feel('dotyk'); close(); run(); };
  const row = (sign: ReactNode, name: string, text: string, hue: number, run: () => void) => (
    <li {...barwa(hue)}><button type="button" className="zn-choice" data-press="" onClick={leave(run)}><i>{sign}</i><span><b>{name}</b><small>{text}</small></span><Icon name="next" size={20} weight={2.6} /></button></li>
  );
  return (
    <div className="zn-startsheet">
      <SheetHead title={t('startTitle')} />
      {friends?.length ? <ul className="zn-heads" aria-label={t('writeWhom')}>{[...friends].sort((a, b) => a.name.localeCompare(b.name)).map((one) => <Head key={one.id} friend={one} onDone={close} />)}</ul> : null}
      <ul className="zn-choices">
        {friends?.length === 0 ? row(<Icon name="plus" size={28} weight={2.6} />, t('addTitle'), t('addText'), 5, () => sheets.open('crew-invite', { kind: 'friend' })) : null}
        {row(<ZnakRozmowy talk={{ kind: 'crew', name: '', theme: 'lemon', sign: 'cup' }} size={48} />, t('crew'), t('crewText'), KIND.crew, () => void newCrew())}
        {row(<ZnakRozmowy talk={{ kind: 'evening', name: '', theme: 'sky' }} size={48} />, t('evening'), t('eveningText'), KIND.evening, () => void newEvening())}
        {row(<Shell size={40} part={0} />, t('capsule'), t('capsuleText'), KIND.capsule, () => void router.push('guest.capsule-new', {}))}
        {row(<Icon name="qr" size={28} weight={2.2} />, t('haveCode'), t('codeText'), 293, () => sheets.open('crew-code', {}))}
      </ul>
    </div>
  );
}

/** A touch on a face is a conversation with that person. */
function Head({ friend: { id, name, avatar }, onDone }: { friend: Friend; onDone(): void }) {
  const t = useT(words);
  const write = useAct(async () => {
    const pair = await data.write('talks.openPair', { personId: id }, { reason: 'crew' });
    if (pair.ok) { onDone(); void writeTo(id, pair.value.id); }
    return pair;
  });
  return (
    <li><button type="button" data-press="" data-s={write.state} aria-label={t('writeTo', { name })} disabled={write.state === 'busy'} onClick={() => void write.run()}><Person name={name} id={id} avatar={avatar} size={62} silent /><b>{firstName(name)}</b></button></li>
  );
}
