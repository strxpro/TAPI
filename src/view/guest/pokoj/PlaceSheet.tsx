import { useEffect, useState } from 'react';
import { usePages } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Field, Photo, Text, toneFor, Wait, Word } from '../../kit';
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
      <h2 className="k-sr">{t('addPlace')}</h2>
      <div style={{ paddingRight: 74 }}><Field label={t('search')} value={typed} onChange={setTyped} type="search" enterKeyHint="search" autoComplete="off" /></div>
      {venues.status === 'loading' ? <Wait rows={5} /> : null}
      {venues.status === 'error' ? <Trouble error={venues.error} height={300} onAgain={() => void venues.refetch()} /> : null}
      {venues.data?.items.length === 0 ? <Block height={120}><Text className="k-mid">{t('nothing')}</Text></Block> : null}
      {places.map(({ id, name, tagline, cover }) => (
        <Block key={id} height={104} tone={toneFor(id)} pad="10px 10px 12px 20px" onPress={() => close({ venueId: id })} label={`${name}. ${f.pick(tagline)}`}>
          <div className="place-row"><Word valign="middle">{name}</Word><Photo photo={cover} shape="round" size={78} /></div>
        </Block>
      ))}
      {venues.hasMore ? <Button tone="block" busy={venues.loadingMore} onPress={() => void venues.loadMore()}>{t('again')}</Button> : null}
    </Gap>
  );
}
