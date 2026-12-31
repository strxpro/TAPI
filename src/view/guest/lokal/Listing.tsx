/** A place from our list: nobody of it is in TAPI yet. Where we know this from, and the three things its people may want: take it over, correct it, take it off. */
import { data, requireSession, useSession } from '../../api';
import type { Id, VenueDetail, VenueListing } from '../../api/contract';
import { emptyDraft, keepDraft } from '../../biz/start/draft';
import { open as phone } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, Icon, TextButton, Wiersz } from '../../kit';
import { sheets, worlds } from '../../shell/app';
import { copy } from './copy';

/** „To mój lokal”: signing in first, when needed, then straight to the last step. `null` = businesses cannot join now. */
export function useClaim(venue: { id: Id; name: string; mine?: boolean }): (() => void) | null {
  const on = useSession()?.flags.biz_signup;
  if (!on || venue.mine) return null;
  return () => void requireSession(() => data.call('session.get', {}), 'account').then((session) => {
    if (!session?.me) return;
    keepDraft({ ...emptyDraft(session.me.id), step: 'contact', claim: true, venueId: venue.id, name: venue.name });
    void worlds.open({ name: 'biz.start', params: {} });
  });
}

/** How to get a table, a cake or a ticket there, in one sentence. Nothing can be booked here. */
export function Ways({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const ways = venue.listing?.booking;
  if (!ways?.note && !ways?.url) return null;
  const { url, note } = ways;
  return (
    <section className="l-words">
      {note ? <p className="l-line">{f.pick(note)}</p> : null}
      {url ? <Button look="soft" icon="globe" onPress={() => void phone.url(url)}>{t('seeSite')}</Button> : null}
    </section>
  );
}

export function Listing({ venue, listing }: { venue: VenueDetail; listing: VenueListing }) {
  const t = useT(copy);
  const f = useFormat();
  const claim = useClaim(venue);
  const report = (reason: 'wrong_info' | 'take_down') => sheets.open('report', { target: 'venue', targetId: venue.id, reason });
  return (
    <section className="l-part" data-part="listing">
      <h2>{t('listTitle')}</h2>
      <p className="l-about">{listing.fullName ? <b>{listing.fullName}. </b> : null}{t('listText', { date: f.date(listing.checkedOn, 'long') })}</p>
      <div className="l-rows">
        {listing.sources.map(({ name, url }) => (
          <Wiersz key={url} start={<span className="l-sign"><Icon name="globe" size={22} weight={2} /></span>} {...(/^https:/.test(url) && { onPress: () => void phone.url(url) })}>{name}</Wiersz>
        ))}
      </div>
      <div className="l-do">
        {claim ? <Button icon="shop" onPress={claim}>{t('claim')}</Button> : null}
        <Button look="soft" icon="edit" onPress={() => report('wrong_info')}>{t('listFix')}</Button>
      </div>
      <div className="l-end"><TextButton onPress={() => report('take_down')}>{t('listRemove')}</TextButton></div>
    </section>
  );
}
