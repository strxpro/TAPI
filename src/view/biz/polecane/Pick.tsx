/** Another venue found by its name. Before the first letter: the ones round the corner. */
import { useDeferredValue, useState } from 'react';
import { usePages } from '../../api';
import { SITE } from '../../api/contract';
import { share } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Empty, Item, List, SearchField, SheetHead, Wait, ZnakLokalu } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Trouble, useBiz, useWords } from '../lokal/common';
import { copy } from './copy';
import './polecane.css';

export default function Pick({ params: { venueId, except }, close }: SheetProps<'recommend-pick'>) {
  const t = useT(copy);
  const w = useWords();
  const f = useFormat();
  const locale = useLocale();
  const { venue } = useBiz();
  const [text, setText] = useState('');
  const q = useDeferredValue(text.trim());
  const all = usePages('venues.list', { ...(q.length > 1 ? { q } : {}), ...(venue && { near: { lat: venue.lat, lng: venue.lng } }), sort: 'near' }, { enabled: venue !== undefined, keepPrevious: true });
  const found = all.data?.items.filter(({ id }) => id !== venueId && !except.includes(id)) ?? [];
  return (
    <div className="po-pick">
      <SheetHead title={t('searchTitle')} />
      <SearchField label={t('search')} placeholder={t('search')} clearLabel={t('clear')} value={text} onChange={setText} />
      {all.status === 'loading' ? <Wait rows={4} /> : all.status === 'error' ? <Trouble error={all.error} onAgain={() => void all.refetch()} />
        : !found.length ? <Empty title={t('nothing')} next={{ name: t('invite'), onPress: () => void share({ text: t('inviteText'), url: `${SITE}/${locale}/dla-lokali` }) }}>{t('nothingText')}</Empty>
          : (
            <List label={t(q.length > 1 ? 'found' : 'near')}>
              {found.map((one) => <Item key={one.id} start={<ZnakLokalu venue={one} size={46} />} sub={`${w.venueKinds[one.kind]}${one.district ? ` · ${one.district}` : ''}`} {...(one.distanceM !== null && { end: f.distance(one.distanceM) })} onPress={() => close(one.id)}>{one.name}</Item>)}
            </List>
          )}
      {all.hasMore ? <Button look="soft" busy={all.loadingMore} onPress={() => void all.loadMore()}>{t('more')}</Button> : null}
    </div>
  );
}
