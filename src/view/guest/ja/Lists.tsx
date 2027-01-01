/** Collections: places put together your way. Kept in the account; the ones from the time when they lived on the phone move by themselves. */
import { useEffect, useState } from 'react';
import { data, listsOnPhone, moveCollections, useMutation, useQuery } from '../../api';
import type { Collection, Id, Me, VenueCard } from '../../api/contract';
import { TEXT } from '../../config/business';
import { storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, Chip, Empty, feel, Field, Icon, IconButton, Line, Photo, pinPath, say, TextButton, Wiersz, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import { Trouble } from './parts';

const NAME = TEXT.roomName;
const PIN = { clipPath: `path('${pinPath(64)}')` };
/** Which one is open. It outlives a visit to a venue from inside of it. */
let opened: Id | null = null;

export function Lists({ me, onClose }: { me: Me; onClose(): void }) {
  const t = useT(copy);
  const list = useQuery('collections.list');
  const save = useMutation('collections.save');
  const [open, setOpen] = useState(opened);
  const [name, setName] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  const show = (id: Id | null) => setOpen((opened = id));
  const { refetch } = list;
  const move = () => {
    if (!listsOnPhone(storage, me.id).length) return;
    setStuck(false);
    moveCollections(me.id, storage, (method, args) => data.call(method, args)).then(() => refetch(), () => setStuck(true));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once for a person
  useEffect(move, [me.id]);

  if (list.status !== 'ready') return <Trouble list={list} />;
  if (open) return <List id={open} name={list.data.find(({ id }) => id === open)?.name ?? ''} onClose={() => show(null)} />;
  const make = async () => {
    const clean = name?.trim();
    if (!clean) return feel('opor');
    const done = await save.run({ name: clean });
    if (!done.ok) return sayWhy(done.error);
    feel('klocek');
    setName(null);
    show(done.value.id);
  };
  const form = name === null ? null : (
    <form className="me-make k-quick" onSubmit={(event) => { event.preventDefault(); void make(); }}>
      <Field label={t('listName')} placeholder={t('listExample')} value={name} onChange={setName} maxLength={NAME} autoFocus enterKeyHint="done" />
      <Line><Button size="small" look="soft" onPress={() => setName(null)}>{t('cancel')}</Button><Button size="small" busy={save.busy} disabled={!name.trim()} onPress={() => void make()}>{t('create')}</Button></Line>
    </form>
  );
  return (
    <>
      <header className="me-listhead"><IconButton icon="back" label={t('allPlaces')} onPress={onClose} /><div><h2>{t('kLists')}</h2></div></header>
      {stuck ? <p className="u-note" role="status">{t('listsMove')} <TextButton onPress={move}>{t('again')}</TextButton></p> : null}
      {form}
      {!list.data.length && !form ? <Empty icon="box" title={t('noLists')} next={{ name: t('newList'), onPress: () => setName('') }}>{t('noListsText')}</Empty> : (
        <div className="me-grid">
          {list.data.map((one) => <Tile key={one.id} one={one} onPress={() => show(one.id)} />)}
          {form ? null : <button type="button" className="me-new" onClick={() => { feel('dotyk'); setName(''); }}><Icon name="plus" size={26} weight={2.4} />{t('newList')}</button>}
        </div>
      )}
    </>
  );
}

/** Three of its places, one behind another. */
function Tile({ one, onPress }: { one: Collection; onPress(): void }) {
  const t = useT(copy);
  return (
    <button type="button" className="me-list" data-press="" onClick={() => { feel('dotyk'); onPress(); }}>
      <span className="me-pile" aria-hidden="true">
        {one.venues.length ? one.venues.slice(-3).map((venue) => <i key={venue.id} {...barwa(venue)} style={PIN}>{venue.cover ? <Photo photo={venue.cover} /> : <ZnakLokalu venue={venue} size={40} />}</i>) : <i style={PIN}><Icon name="bookmark" size={24} /></i>}
      </span>
      <b>{one.name}</b><small>{t('places', { count: one.venues.length })}</small>
    </button>
  );
}

function List({ id, name, onClose }: { id: Id; name: string; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('collections.get', { collectionId: id });
  const saved = useQuery('saves.list').data?.venues ?? [];
  const put = useMutation('collections.put', {
    optimistic: (patch, { collectionId, venueId, inside }) =>
      patch('collections.get', (now) => {
        if (now.id !== collectionId) return now;
        const rest = now.venues.filter((venue) => venue.id !== venueId);
        const card = saved.find((venue) => venue.id === venueId);
        return { ...now, venues: inside && card ? [...rest, card] : rest };
      }),
  });
  const save = useMutation('collections.save');
  const drop = useMutation('collections.remove');
  const [typed, setTyped] = useState<string | null>(null);
  const title = list.data?.name ?? name;
  const inside = list.data?.venues ?? [];
  const rest = saved.filter((venue) => !inside.some((other) => other.id === venue.id));

  const set = async (venue: VenueCard, wanted: boolean) => {
    feel(wanted ? 'klocek' : 'cofnij');
    const done = await put.run({ collectionId: id, venueId: venue.id, inside: wanted });
    if (!done.ok) sayWhy(done.error);
  };
  const rename = async () => {
    const clean = typed?.trim();
    if (!clean) return feel('opor');
    const done = clean === title ? null : await save.run({ collectionId: id, name: clean });
    if (done && !done.ok) return sayWhy(done.error);
    feel('zgoda');
    setTyped(null);
  };
  const remove = async () => {
    const venueIds = inside.map((venue) => venue.id);
    const done = await drop.run({ collectionId: id });
    if (!done.ok) return sayWhy(done.error);
    feel('cofnij');
    onClose();
    say(t('listGone', { name: title }), { undo: () => void save.run({ name: title, venueIds }).then((back) => { if (!back.ok) sayWhy(back.error); }) });
  };
  return (
    <>
      <header className="me-listhead">
        <IconButton icon="back" label={t('back')} onPress={onClose} />
        <div><h2>{title}</h2><p>{t('places', { count: inside.length })}</p></div>
        <IconButton icon="edit" look="bare" label={`${t('rename')}: ${title}`} onPress={() => setTyped(typed === null ? title : null)} />
        <IconButton icon="trash" look="bare" label={t('listRemove', { name: title })} onPress={() => void remove()} />
      </header>
      {typed === null ? null : (
        <form className="me-make k-quick" onSubmit={(event) => { event.preventDefault(); void rename(); }}>
          <Field label={t('listName')} value={typed} onChange={setTyped} maxLength={NAME} autoFocus enterKeyHint="done" />
          <Line><Button size="small" look="soft" onPress={() => setTyped(null)}>{t('cancel')}</Button><Button size="small" busy={save.busy} disabled={!typed.trim()} onPress={() => void rename()}>{t('saveName')}</Button></Line>
        </form>
      )}
      {list.status !== 'ready' ? <Trouble list={list} /> : inside.length ? null : <p className="me-lead">{rest.length ? t('listEmpty') : t('listNothing')}</p>}
      {inside.map((venue) => (
        <div key={venue.id} className="me-line">
          <Wiersz start={<ZnakLokalu venue={venue} size={52} />} sub={f.open(venue.open)} morph={`venue-${venue.id}`} onPress={(press) => router.push('guest.venue', { venueId: venue.id }, press)}>{venue.name}</Wiersz>
          <button type="button" className="me-off" aria-label={t('listTake', { name: venue.name })} onClick={() => void set(venue, false)}><Icon name="close" size={16} weight={2.6} /></button>
        </div>
      ))}
      {list.data && rest.length ? (
        <section className="u-group">
          <div className="u-group-head"><h2>{t('listAdd')}</h2></div>
          <div className="me-chips">{rest.map((venue) => <Chip key={venue.id} icon="plus" label={t('listPut', { name: venue.name })} onPress={() => void set(venue, true)}><ZnakLokalu venue={venue} size={24} /> {venue.name}</Chip>)}</div>
        </section>
      ) : null}
    </>
  );
}
