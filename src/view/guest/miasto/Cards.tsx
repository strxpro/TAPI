/** „Dobre adresy”: a box of real business cards, the same size for everybody. A tap turns a card over, a throw puts it at the back. */
import { memo, useMemo, useState } from 'react';
import { useQuery } from '../../api';
import { makeLink, type ContactCard, type VenueLinks } from '../../api/contract';
import { Button, Pietro, Talia, say, type Karta, type KartaAct } from '../../kit';
import { open as phone, shareContact } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { kindText } from '../../i18n/kind';
import { router, sheets } from '../../shell/app';
import type { City } from './data';
import { words } from './words';

const siteOf = ({ website, facebook }: VenueLinks) => website ?? facebook;

export const Cards = memo(function Cards({ city, hue }: { city: City; hue: number }) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const all = useQuery('venues.cards', { ...city.args, limit: 30 }, { keepPrevious: true });
  const cards = all.data?.cards;
  const byId = useMemo(() => new Map((cards ?? []).map((card) => [card.id, card])), [cards]);
  const deck = useMemo<Karta[]>(() => (cards ?? []).map((card) => ({
    id: card.id, name: card.name, what: kindText(card, locale), street: card.address.split(',')[0]!, picture: card.cover, kind: card.kind, hue: card, logo: card.logo ?? null, phone: card.phone && spaced(card.phone),
  })), [cards, locale]);
  const [top, setTop] = useState<string | null>(null);
  const first = byId.get(top ?? '') ?? cards?.[0];
  const of = (card: Karta): ContactCard => byId.get(card.id)!;
  const acts = (card: Karta): readonly KartaAct[] => {
    const venue = of(card);
    const site = siteOf(venue.links);
    return [
      { id: 'way', icon: 'route', name: t('route'), onPress: () => sheets.open('way', { lat: venue.lat, lng: venue.lng, name: venue.name, distanceM: venue.distanceM }) },
      ...(site ? [{ id: 'site', icon: 'globe' as const, name: t('site'), onPress: () => void phone.url(site, true) }] : []),
      ...(venue.links.instagram ? [{ id: 'instagram', icon: 'camera' as const, name: t('instagram'), onPress: () => void phone.url(venue.links.instagram!) }] : []),
    ];
  };
  if (!deck.length) return all.status === 'ready' ? null : <Pietro hue={hue} title={t('cards')} full={false} id="cards" edge="wave"><p className="od-lead">{t('building')}</p></Pietro>;
  return (
    <Pietro hue={hue} title={t('cards')} full={false} id="cards" edge="wave">
      <Talia cards={deck} label={t('cards')} note={first?.listed ? t('cardsListed', { date: first.checkedOn ? f.date(first.checkedOn, 'short') : '' }) : first?.updatedAt ? t('cardsGiven', { date: f.date(first.updatedAt, 'short') }) : t('cardsNote')} onTop={setTop}
        onCall={(card) => void phone.phone(of(card).phone ?? '').catch(() => say(t('callFailed'), { urgent: true }))}
        acts={acts} onSave={(card) => shareContact(of(card), { page: makeLink('venue', of(card).slug), ...(of(card).updatedAt && { note: t('cardsGiven', { date: f.date(of(card).updatedAt!, 'short') }) }) })} />
      {first ? <div className="od-do"><Button look="soft" arrow onPress={(press) => router.push('guest.venue', { venueId: first.id }, press)}>{t('enterNamed', { name: first.name })}</Button></div> : null}
    </Pietro>
  );
});

/** "+48 12 345 67 89" reads better in groups; a number that is already written in groups stays as it is. */
const spaced = (phoneNumber: string): string => (/\s/.test(phoneNumber.replace(/^\+\d+\s*/, '')) ? phoneNumber.replace(/^\+(?:48|39)\s*/, '') : phoneNumber.replace(/^\+(?:48|39)\s*/, '').replace(/(\d{3})(?=\d)/g, '$1 '));
