import { useEffect, useState } from 'react';
import { usePages } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Icon, Item, List, Photo, SearchField, SheetHead, toneFor, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Gap, Trouble } from '../ekipa/parts';
import { copy } from './copy';

export default function PlaceSheet({ close }: SheetProps<'room-place'>) {
  const t = useT(copy);
  const f = useFormat();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), 220);
    return () => clearTimeout(timer);
  }, [typed]);
  const venues = usePages('venues.list', q ? { q } : {}, { keepPrevious: true });
  // Friends choose here, nobody buys the first place: what is paid for stands at the end.
  const places = [...(venues.data?.items ?? [])].sort((a, b) => Number(a.sponsored) - Number(b.sponsored));
  return (
    <Gap>
      <SheetHead title={t('addPlace')} />
      <SearchField clearLabel={t('clear')} label={t('search')} value={typed} onChange={setTyped} enterKeyHint="search" autoComplete="off" />
      {venues.status === 'loading' ? <Wait rows={5} /> : null}
      {venues.status === 'error' ? <Trouble error={venues.error} height={300} onAgain={() => void venues.refetch()} /> : null}
      {venues.data?.items.length === 0 ? <p className="room-note">{t('nothing')}</p> : null}
      {places.length ? (
        <List label={t('addPlace')}>
          {places.map(({ id, name, tagline, cover }) => (
            <Item key={id} start={<span className="chat-photo" data-tone={toneFor(id)}>{cover ? <Photo photo={cover} /> : <Icon name="pin" size={20} />}</span>} end={<Icon name="plus" size={18} />} sub={f.pick(tagline)} onPress={() => close({ venueId: id })}>{name}</Item>
          ))}
        </List>
      ) : null}
      {venues.hasMore ? <Button look="quiet" busy={venues.loadingMore} onPress={() => void venues.loadMore()}>{t('morePlaces')}</Button> : null}
    </Gap>
  );
}
