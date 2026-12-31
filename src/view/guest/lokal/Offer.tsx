import { useQuery, data } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, PodpisLokalu, SheetHead, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import { OfferBlock, useWindow } from './OfferBlock';
import { Trouble } from './parts';
import type { Offer as OfferData } from '../../api/contract';
import './lokal.css';

export default function Offer({ params, close }: SheetProps<'offer'>) {
  const t = useT(copy);
  const { offerId, venueId } = params;
  const venue = useQuery('venues.get', { venueId });
  if (venue.status === 'loading') return <Wait blocks={[0.6, 1.4, 0.6]} />;
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  const offer = venue.data.offers.find((one) => one.id === offerId);
  const go = () => {
    close();
    if (router.screen.name !== 'guest.venue') router.push('guest.venue', { venueId });
  };
  if (!offer) return <Empty title={t('offerGone')} next={{ name: t('toVenue'), onPress: go }}>{t('offerGoneText')}</Empty>;
  return <Card offer={offer} onVenue={go} onTaken={(claimId) => { close({ claimId }); router.push('guest.claim', { claimId }); }} />;
}

function Card({ offer, onVenue, onTaken }: { offer: OfferData; onVenue(): void; onTaken(claimId: string): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const facts = [
    offer.reward.type === 'percent' ? w.legal.alcoholExcluded : null,
    useWindow(offer),
    offer.left === null ? null : t('left', { count: offer.left }),
    offer.validTo ? t('until', { date: f.date(offer.validTo, 'long', { now: data.serverNow() }) }) : null,
  ].filter((fact): fact is string => Boolean(fact));
  return (
    <div className="l-sheet" {...barwa(offer.venue)}>
      <SheetHead title={f.pick(offer.title)} />
      <PodpisLokalu venue={offer.venue} size={44} />
      <OfferBlock offer={offer} onTaken={onTaken} />
      {facts.length ? <ul className="l-truths">{facts.map((fact) => <li key={fact}>{fact}</li>)}</ul> : null}
      <Button look="soft" onPress={onVenue}>{t('toVenue')}</Button>
    </div>
  );
}
