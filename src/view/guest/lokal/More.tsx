import { useQuery } from '../../api';
import { makeLink } from '../../api/contract';
import { open as phone, share } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Item, List, SheetHead, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Trouble, useKeep } from './parts';
import type { VenueDetail } from '../../api/contract';
import './lokal.css';

/** The menu behind the three dots. */
export default function More({ params, close }: SheetProps<'venue-more'>) {
  const venue = useQuery('venues.get', params);
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  if (venue.status !== 'ready') return <Wait blocks={[0.6, 2]} />;
  return <Rows venue={venue.data} close={close} />;
}

function Rows({ venue, close }: { venue: VenueDetail; close(): void }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const keep = useKeep(venue);
  const away = (go: () => void) => () => {
    close();
    go();
  };
  return (
    <div className="v-sheet">
      <SheetHead title={venue.name} sub={[w.venueKinds[venue.kind], venue.district].filter(Boolean).join(' · ')} />
      <List>
        <Item icon="bookmark" onPress={away(keep)} arrow={false}>{t(venue.saved ? 'unsave' : 'save')}</Item>
        <Item icon="route" sub={t('routeSub')} onPress={away(() => void phone.maps(venue.lat, venue.lng))} arrow={false}>{t('route')}</Item>
        <Item icon="share" sub={t('shareSub')} onPress={away(() => void share({ text: venue.name, url: makeLink('venue', venue.slug) }))} arrow={false}>{t('share')}</Item>
        <Item icon="flag" sub={t('reportSub')} onPress={away(() => sheets.open('report', { target: 'venue', targetId: venue.id }))} arrow={false}>{t('reportVenue')}</Item>
        <Item icon="info" sub={t('termsSub')} onPress={away(() => sheets.open('legal', { doc: 'terms' }))} arrow={false}>{t('terms')}</Item>
      </List>
    </div>
  );
}
