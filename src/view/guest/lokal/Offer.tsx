import { useQuery, data } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, Line, Text, Wait, Photo } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { toneFor } from '../../theme';
import { copy } from './copy';
import { OfferBlock, usePrices, useWindow } from './OfferBlock';
import { Trouble } from './parts';
import type { Offer as OfferData } from '../../api/contract';
import './lokal.css';

export default function Offer({ params, close }: SheetProps<'offer'>) {
  const t = useT(copy);
  const { offerId, venueId } = params;
  const venue = useQuery('venues.get', { venueId });
  if (venue.status === 'loading') return <Wait blocks={[1.4, 1]} height={360} />;
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" height={340} />;
  const offer = venue.data.offers.find((one) => one.id === offerId);
  const go = () => {
    close();
    if (router.screen.name !== 'guest.venue') router.push('guest.venue', { venueId });
  };
  if (!offer) return <Empty height={340} title={t('offerGone')} next={{ name: t('toVenue'), onPress: go }}>{t('offerGoneText')}</Empty>;
  return <Card offer={offer} tone={toneFor(venueId)} onVenue={go} onTaken={(claimId) => { close({ claimId }); router.push('guest.claim', { claimId }); }} />;
}

function Card({ offer, tone, onVenue, onTaken }: { offer: OfferData; tone: ReturnType<typeof toneFor>; onVenue(): void; onTaken(claimId: string): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const prices = usePrices(offer.reward);
  const when = useWindow(offer);
  const facts = [
    f.pick(offer.terms),
    prices,
    offer.reward.type === 'percent' ? w.legal.alcoholExcluded : null,
    when,
    offer.left === null ? null : t('left', { count: offer.left }),
    offer.validTo ? t('until', { date: f.date(offer.validTo, 'long', { now: data.serverNow() }) }) : null,
  ].filter((fact): fact is string => Boolean(fact));
  return (
    <div className="v-sheet" data-tone={tone}>
      <Text style={{ padding: '14px 70px 0 16px' }}>{offer.venue.name}</Text>
      {offer.photo ? <Photo photo={offer.photo} height={150} radius={34} style={{ marginTop: 14 }} /> : null}
      <ul className="v-facts">{facts.map((fact) => <li key={fact}><Text kind="small">{fact}</Text></li>)}</ul>
      <OfferBlock offer={offer} height={190} onTaken={onTaken} />
      <Line height={64}><Button grow={1} tone="tint" onPress={onVenue}>{t('toVenue')}</Button></Line>
    </div>
  );
}
