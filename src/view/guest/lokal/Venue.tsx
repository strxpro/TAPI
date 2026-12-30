import { useEffect, useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { Booking, VenueCard, VenueDetail } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { CITY } from '../../config/business';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Line, Pair, Photo, say, Screen, Stack, Text, toneFor, Wait, Word, type Press } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { knownVenue } from '../miasto/known';
import { TablePeek } from '../rezerwacja/TablePeek';
import { copy } from './copy';
import { OfferBlock } from './OfferBlock';
import { nameHeight, nameShape, Trouble, useOpenWords } from './parts';
import { Rest } from './Rest';
import './lokal.css';

export default function Venue({ params, entryKey, active }: ScreenProps<'guest.venue'>) {
  const venue = useQuery('venues.get', params);
  const id = 'venueId' in params ? params.venueId : venue.data?.id;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  // The block that was touched already said the name, the photo and the hours.
  const card = id ? knownVenue(id) : null;
  const shown: Shown | null = venue.data ?? card;
  const words = useOpenWords(shown ?? undefined, venue.refetch);
  const w = glossary[useLocale()];
  const tone = id ? { tone: toneFor(id) } : {};
  const frame = { ...tone, onClose: () => void router.back(), scrollRef: box };

  if (venue.status === 'loading' && !shown) return <Screen {...frame} left=" "><Wait blocks={[0.7, 2.1, 1, 1.2]} tone="tint" /></Screen>;
  if (venue.status === 'error' || !shown)
    return (
      <Screen {...frame} {...(card && { left: words })}>
        {card ? <Word heading={1} height={nameHeight(card.name)} {...nameShape(card.name)} style={NAME}>{card.name}</Word> : null}
        <Trouble error={venue.error} onAgain={venue.refetch} {...(id && { tone: 'tint' as const })} />
      </Screen>
    );
  return (
    <Screen {...frame} scroll left={words} right={shown.sponsored ? <Text kind="note" as="span">{w.legal.ad}</Text> : undefined}>
      <Page venue={shown} active={active} />
    </Screen>
  );
}

/** By then the opened screen lies over this one. */
const UNDER_MS = 700;
const YOUR_TABLE = 104;

const NAME = { margin: '0 14px 2px' };

type Opened = 'menu' | 'table' | null;
/** The card first, the whole venue a moment later, on the same blocks. */
type Shown = VenueCard & Partial<VenueDetail>;
const isWhole = (venue: Shown): venue is VenueDetail => venue.offers !== undefined;

function Page({ venue, active }: { venue: Shown; active: boolean }) {
  const t = useT(copy);
  const [opened, setOpened] = useState<Opened>(null);
  const f = useFormat();
  const whole = isWhole(venue);
  const { booking, phone: number } = venue;
  const mine = useYourTable(venue.id);
  const height = nameHeight(venue.name);
  const offer = venue.offers?.find((one) => one.id === venue.offer?.id) ?? venue.offers?.find((one) => one.my.canClaim) ?? venue.offers?.[0];
  const bare = whole && !offer && !venue.hasMenu && !booking && !number;
  const both = venue.hasMenu && (booking || number);
  const toggle = (next: Opened) => {
    feel(next ? 'zatrzask' : 'cofnij');
    setOpened(next);
  };
  // Its screen covers this one: coming back, nobody should be asked to book the same hour again.
  const booked = () => void setTimeout(() => setOpened(null), UNDER_MS);
  // On a small phone the block that has just grown may end under the edge of the screen.
  useEffect(() => {
    if (!opened) return;
    const late = setTimeout(() => [...document.querySelectorAll(`[data-part=${opened}]`)].at(-1)?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'instant' : 'smooth' }), 260);
    return () => clearTimeout(late);
  }, [opened]);
  // Something was closed or switched off while the block stood open.
  useEffect(() => {
    if (!whole) return;
    if ((opened === 'table' && !booking) || (opened === 'menu' && !venue.hasMenu)) setOpened(null);
  }, [opened, booking, venue.hasMenu, whole]);

  return (
    <>
      {venue.preview ? <Block tone="flip" grow={0} pad="12px 20px" radius={24}><Text kind="small">{t('onlyYou')}</Text></Block> : null}
      <Word heading={1} height={height} {...nameShape(venue.name)} style={NAME}>{venue.name}</Word>
      <Stack className={`v-first ${opened ? 'v-open' : ''} ${bare ? 'v-bare' : ''}`} height={0} style={{ '--name': `${height + (mine ? YOUR_TABLE + 6 : 0)}px`, height: undefined } as React.CSSProperties}>
        <Block
          tone="flip" pad={0} grow={opened ? 0.62 : 2.15} morph={`photos-${venue.id}`} label={t('photosOf', { name: venue.name })}
          {...((opened || venue.photos?.length) && { onPress: (press: Press) => (opened ? toggle(null) : router.push('guest.photos', { venueId: venue.id }, press)) })}
        >
          {venue.cover ? <Photo photo={venue.cover} /> : <Word valign="middle" align="middle" max={100} label=" " style={{ margin: opened ? 8 : 24 }}>{venue.name.trim().charAt(0).toLocaleUpperCase()}</Word>}
        </Block>
        {!whole ? (
          <Line aria-hidden="true">
            <Block tone="tint" />
            {venue.takesBookings ? <Block tone="tint" pad="14px 12px"><Word align="middle" valign="middle" lines={1} max={120}>{t('table')}</Word></Block> : null}
          </Line>
        ) : null}
        {venue.hasMenu || booking || number ? (
          <Line grow={opened ? 2.5 : 1} role="group" aria-label={t('actions')}>
            {venue.hasMenu ? (
              <Block
                tone="tint" tempo="choose" grow={opened === 'menu' ? 3.4 : 1} pad={opened === 'menu' ? '16px 18px' : '14px 12px'} morph={`menu-${venue.id}`}
                label={opened === 'menu' ? t('wholeMenu') : t('menu')} data={{ 'data-part': 'menu' }}
                onPress={(press) => (opened === 'menu' ? router.push('guest.menu', { venueId: venue.id }, press) : toggle('menu'))}
              >
                {opened === 'menu' ? <MenuPeek venueId={venue.id} /> : <Word align="middle" valign="middle" lines={1} max={120} tall={opened !== null}>{t('menu')}</Word>}
              </Block>
            ) : null}
            {booking ? (
              opened === 'table' ? (
                <Block key="table" tone="tint" tempo="choose" grow={3.4} pad="12px 14px" role="group" label={t('table')} data={{ 'data-part': 'table' }}>
                  <TablePeek venue={{ ...venue, booking, phone: number ?? null, timezone: venue.timezone ?? CITY.timezone }} onBooked={booked} />
                </Block>
              ) : (
                <Block key="table" tone="tint" tempo="choose" pad="14px 12px" label={t('table')} data={{ 'data-part': 'table' }} onPress={() => toggle('table')}>
                  <Word align="middle" valign="middle" lines={1} max={120} tall={opened !== null}>{t('table')}</Word>
                </Block>
              )
            ) : number ? (
              <Block tone="tint" pad="14px 12px" label={t('call')} onPress={() => void phone.phone(number)}>
                <Word align="middle" valign="middle" lines={1} max={120} tall={opened !== null && Boolean(both)}>{t('call')}</Word>
              </Block>
            ) : null}
          </Line>
        ) : null}
        {offer ? <OfferBlock key={offer.id} offer={offer} grow={opened ? 0.8 : 1.3} short={opened !== null} onMore={() => sheets.open('offer', { offerId: offer.id, venueId: venue.id })} /> : !whole && venue.offer ? (
          <Block tone="flip" grow={1.3} pad="18px 22px 20px"><Word valign="middle">{f.pick(venue.offer.title)}</Word></Block>
        ) : null}
      </Stack>
      {mine ? <YourTable booking={mine} timezone={venue.timezone ?? CITY.timezone} /> : null}
      <Keep venue={venue} />
      {whole ? <Rest venue={venue} shownOffer={offer?.id} active={active} /> : null}
    </>
  );
}

/** The nearest table this person has here. */
function useYourTable(venueId: string) {
  const signedIn = Boolean(useSession()?.me);
  const mine = useQuery('bookings.mine', { when: 'upcoming' }, { enabled: signedIn });
  return mine.data?.items.find((one) => one.venue.id === venueId && (one.status === 'confirmed' || one.status === 'pending'));
}

/** Its hour, one touch from its screen. */
function YourTable({ booking, timezone }: { booking: Booking; timezone: string }) {
  const t = useT(copy);
  const f = useFormat();
  const when = f.day(booking.date, { timeZone: timezone, now: data.serverNow() });
  const time = f.time(booking.time);
  return (
    <Block tone="flip" height={YOUR_TABLE} pad="14px 22px" morph={`booking-${booking.id}`} label={`${t('yourTable')}: ${when}, ${time}`} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}>
      <div className="v-mine">
        <Word valign="middle" lines={1}>{time}</Word>
        <Text as="div" align="end"><span className="v-cap"><span>{when}</span></span><br />{t('yourTable')}</Text>
      </div>
    </Block>
  );
}

/** The first four things from the menu; the block itself opens the rest. */
function MenuPeek({ venueId }: { venueId: string }) {
  const t = useT(copy);
  const f = useFormat();
  const menu = useQuery('venues.menu', { venueId });
  if (menu.status === 'loading') return <Wait blocks={[1, 1, 1]} tone="deep" />;
  if (menu.status === 'error') return <Text kind="small" className="k-mid">{t('wholeMenu')}</Text>;
  const dishes = menu.data.flatMap((section) => section.items).filter((dish) => dish.available).slice(0, 4);
  return (
    <div className="v-peek">
      {dishes.map((dish) => (
        <Pair key={dish.id} kind="body"><span>{f.pick(dish.name)}</span><span>{dish.priceGrosze === null ? '' : f.money(dish.priceGrosze)}</span></Pair>
      ))}
      <Text kind="small" as="span"><u>{t('wholeMenu')}</u></Text>
    </div>
  );
}

/** Save and go: the two things people do before they are here. */
function Keep({ venue }: { venue: VenueCard }) {
  const t = useT(copy);
  const save = useMutation('saves.set', {
    reason: 'save',
    optimistic: (change, { id, saved }) => {
      change('venues.get', (one) => (one.id === id ? { ...one, saved } : one));
      change('venues.list', (page) => ({ ...page, items: page.items.map((one) => (one.id === id ? { ...one, saved } : one)) }));
    },
    onSuccess: ({ saved }) => feel(saved ? 'klocek' : 'cofnij'),
  });
  const problem = useProblem(save.error, data.serverNow());
  const told = useRef<unknown>(null);
  useEffect(() => {
    if (!save.error || told.current === save.error) return;
    told.current = save.error;
    feel('odmowa');
    if (problem) say(problem.title);
  }, [save.error, problem]);
  return (
    <Line height={104}>
      <Block tone={venue.saved ? 'flip' : 'tint'} tempo="choose" grow={venue.saved ? 1.5 : 1} pressed={venue.saved} onPress={() => void save.run({ type: 'venue', id: venue.id, saved: !venue.saved })} pad="16px 18px">
        <Word align="middle" valign="middle" lines={1}>{venue.saved ? t('saved') : t('save')}</Word>
      </Block>
      <Block tone="tint" onPress={() => void phone.maps(venue.lat, venue.lng)} pad="16px 18px"><Word align="middle" valign="middle" lines={1}>{t('go')}</Word></Block>
    </Line>
  );
}

