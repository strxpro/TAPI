/** One person from close: who, where they are, a word to them. Quieter under it: hide my stories from them, part ways, block, report. With `roomId` also what the host of that evening may do. */
import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import { LEVELS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, CloseButton, Empty, feel, Icon, Item, List, Person, say, SwitchRow, useAct, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import type { HereNow, Person as Somebody } from '../../api/contract';
import { openFriend, useComing, writeTo } from './go';
import { Knows } from './Knows';
import { Ask, firstName, Gap, Refusal, serverNow, Trouble, useWords } from './parts';
import { words } from './words';
import './ekipa.css';

export default function PersonSheet({ params: { personId, roomId }, close }: SheetProps<'crew-person'>) {
  const t = useT(copy);
  const n = useT(words);
  const f = useFormat();
  const g = useWords();
  const friends = useQuery('friends.list');
  const room = useQuery('rooms.get', { roomId: roomId ?? '' }, { enabled: roomId !== undefined });
  const here = useQuery('friends.here').data?.friends.find((one) => one.person.id === personId && Date.parse(one.until) > serverNow()) ?? null;
  /** On their page everything about them is already there: the sheet is only the quiet rest. */
  const [onPage] = useState(() => { const { name, params } = router.screen; return name === 'guest.friend' && 'personId' in params && params.personId === personId; });
  const [rest, setRest] = useState(false);
  const [asking, setAsking] = useState<'remove' | 'block' | 'kick' | null>(null);
  const friend = friends.data?.find(({ id }) => id === personId);
  const hidden = useQuery('moments.hidden', {}, { enabled: friend !== undefined }).data?.some(({ id }) => id === personId) ?? false;
  const member = room.data?.people.find(({ id }) => id === personId);
  const person = friend ?? member;
  /** Parting ways waits one touch further while there is something better to do with this person. */
  const folded = friend !== undefined && !onPage && !rest;
  const gone = (text: string) => () => {
    feel('odmowa');
    say(text);
    close();
  };
  const remove = useMutation('friends.remove', { onSuccess: gone(t('removed')) });
  const block = useMutation('friends.block', { onSuccess: gone(g.done.blocked) });
  const kick = useMutation('rooms.removeMember', { onSuccess: gone(t('kicked')) });
  const hide = useMutation('moments.setHidden', {
    optimistic: (change, { hidden: on }) => change('moments.hidden', (list) => (on ? [...list, { id: personId, name: person?.name ?? '', avatar: person?.avatar ?? null }] : list.filter(({ id }) => id !== personId))),
  });

  if (!person) {
    if (friends.status === 'error') return <Trouble error={friends.error} height={320} onAgain={() => void friends.refetch()} />;
    if (friends.status === 'loading' || (roomId && room.status === 'loading')) return <Wait height={320} blocks={[2, 0.6, 0.6]} />;
    return <Empty height={200} title={t('noFriends')}>{t('nobody')}</Empty>;
  }
  return (
    <Gap>
      <header className="zn-sheetwho" data-big={!onPage || undefined}>
        <CloseButton look="ink" onPress={() => close()} />
        <Person name={person.name} id={person.id} avatar={person.avatar} size={onPage ? 60 : 88} silent />
        <span><h1>{person.name}</h1>
          {onPage ? null : here ? <p data-now=""><Icon name="pin" size={16} weight={2.6} filled />{here.venue?.name ?? n('onMap')}, {n('till', { time: f.time(here.until) })}</p>
            : friend ? <p>{friend.lastVisit ? n('lastBeen', { venue: friend.lastVisit.venue.name }) : f.pick(LEVELS.find(({ level }) => level === friend.level)?.name ?? LEVELS[0].name)}</p> : member?.owner ? <p>{t('host')}</p> : null}
        </span>
      </header>
      {asking === 'block' ? <Ask what="blockPerson" busy={block.busy} error={block.error} onYes={() => void block.run({ personId })} onNo={() => setAsking(null)} /> : null}
      {asking === 'remove' ? <Ask title={t('removeAsk')} body={t('removeText')} busy={remove.busy} error={remove.error} onYes={() => void remove.run({ personId })} onNo={() => setAsking(null)} /> : null}
      {asking === 'kick' && roomId ? <Ask title={t('kickAsk')} body={t('kickText')} busy={kick.busy} error={kick.error} onYes={() => void kick.run({ roomId, personId })} onNo={() => setAsking(null)} /> : null}
      {asking ? null : (
        <>
          {friend && !onPage ? <Together person={friend} here={here} onLeave={close} /> : null}
          {friend ? <SwitchRow icon="eye" sub={n('hideMineText')} value={hidden} disabled={hide.busy} onChange={(next) => void hide.run({ personId, hidden: next })}>{n('hideMine')}</SwitchRow> : null}
          <Refusal error={hide.error} />
          <List label={person.name}>
            {friend && !onPage ? <Item icon="user" onPress={(press) => { close(); openFriend(personId, press); }}>{n('openPage')}</Item> : null}
            {roomId && room.data?.mine && member && !member.me ? <Item icon="out" arrow={false} onPress={() => setAsking('kick')}>{t('kick')}</Item> : null}
            {folded ? <Item icon="more" arrow={false} onPress={() => setRest(true)}>{n('removeBlockReport')}</Item> : (
              <>
                {friend ? <Item icon="minus" arrow={false} onPress={() => setAsking('remove')}>{t('remove')}</Item> : null}
                <Item icon="lock" arrow={false} onPress={() => setAsking('block')}>{g.buttons.block}</Item>
                <Item icon="flag" arrow={false} onPress={() => sheets.open('report', { target: 'person', targetId: personId })}>{g.buttons.report}</Item>
              </>
            )}
          </List>
        </>
      )}
    </Gap>
  );
}

/** The two things one wants from a friend. „Idę tam” only when they are somewhere. */
function Together({ person, here, onLeave }: { person: Somebody; here: HereNow | null; onLeave(): void }) {
  const n = useT(words);
  const write = useAct(async () => {
    const done = await writeTo(person.id, here?.talkId);
    if (done.ok) onLeave();
    return done;
  });
  return (
    <div className="zn-two">
      <Button look={here ? 'soft' : 'main'} icon="chat" act={write}>{n('write')}</Button>
      {here ? <Come person={person} here={here} /> : null}
    </div>
  );
}
function Come({ person, here }: { person: Somebody; here: HereNow }) {
  const n = useT(words);
  const coming = useComing(person, here);
  return (
    <>
      {coming.told ? <Button icon="route" onPress={coming.way}>{n('showWay')}</Button> : <Button icon="walk" act={coming.act}>{n('goThere')}</Button>}
      <Knows name={firstName(person.name)} coming={coming} />
    </>
  );
}
