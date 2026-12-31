import { useQuery, useSession } from '../../api';
import { makeLink } from '../../api/contract';
import { share } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Icon, SheetHead, SwitchRow, Wait, Wiersz, type IconName } from '../../kit';
import { emptyDraft, keepDraft } from '../../biz/start/draft';
import { sheets, worlds } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { goThere } from './Card';
import { Leaf } from './Leaf';
import { Trouble, useFollow, useKeep, useMetres } from './parts';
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
  const { keep } = useKeep(venue);
  const follow = useFollow(venue);
  const away = (go: () => void) => () => {
    close();
    go();
  };
  const metres = useMetres(venue);
  // Nobody runs it yet: the only case in which „To mój lokal” leads anywhere.
  const session = useSession();
  const me = session?.me?.id;
  const free = (useQuery('biz.venues.search', { q: venue.name }, { enabled: Boolean(me && session?.flags.biz_signup) && !venue.mine }).data ?? []).some(({ id, claimable }) => claimable && id === venue.id);
  const claim = () => {
    if (!me) return;
    keepDraft({ ...emptyDraft(me), step: 'contact', claim: true, venueId: venue.id, name: venue.name });
    void worlds.open({ name: 'biz.start', params: {} });
  };
  return (
    <Leaf hue={venue}>
      <SheetHead title={venue.name} sub={[w.venueKinds[venue.kind], venue.district].filter(Boolean).join(', ')} />
      <div className="l-rows">
        <Row icon="bookmark" onPress={away(keep)}>{t(venue.saved ? 'unsave' : 'save')}</Row>
        <Row icon="near" sub={t('routeSub')} onPress={away(() => goThere(venue, metres))}>{t('route')}</Row>
        <Row icon="share" sub={t('shareSub')} onPress={away(() => void share({ text: venue.name, url: makeLink('venue', venue.slug) }))}>{t('share')}</Row>
        <Row icon="flag" sub={t('reportSub')} onPress={away(() => sheets.open('report', { target: 'venue', targetId: venue.id }))}>{t('reportVenue')}</Row>
        {free ? <Row icon="shop" sub={t('claimSub')} onPress={away(claim)}>{t('claim')}</Row> : null}
        <Row icon="info" sub={t('termsSub')} onPress={away(() => sheets.open('legal', { doc: 'terms' }))}>{t('terms')}</Row>
      </div>
      {follow.on ? <SwitchRow icon="bell" sub={t('ringSub')} value={follow.rings} onChange={(next) => void follow.set(true, next)}>{t('ringRow')}</SwitchRow> : null}
      <Button look="soft" onPress={() => close()}>{t('cancel')}</Button>
    </Leaf>
  );
}

const Row = ({ icon, sub, onPress, children }: { icon: IconName; sub?: string; onPress(): void; children: string }) => (
  <Wiersz start={<span className="l-sign"><Icon name={icon} size={22} weight={2} /></span>} {...(sub && { sub })} onPress={onPress}>{children}</Wiersz>
);
