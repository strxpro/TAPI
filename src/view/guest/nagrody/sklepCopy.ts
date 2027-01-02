/** The words of the shop and of one reward. Apart from `copy.ts`, so the stamps do not carry them. */
import { POINTS } from '../../config/business';
import { defineCopy } from '../../i18n/core';

const FIRST = POINTS.visit + POINTS.firstVisit;

export const copy = defineCopy({
  pl: {
    title: 'Nagrody', points: { one: 'punkt', few: 'punkty', many: 'punktów' }, afford: { one: 'Stać Cię na {count} nagrodę', few: 'Stać Cię na {count} nagrody', many: 'Stać Cię na {count} nagród' }, saving: 'Do pierwszej nagrody brakuje {points}', earn: 'Jak zbierać',
    stranger: 'Weź je za punkty', strangerText: `Pierwsza wizyta w lokalu to od razu ${FIRST} punktów.`, join: 'Załóż konto',
    today: 'Wybrane na dziś', search: 'Nagroda albo lokal', clear: 'Wyczyść', kinds: 'Rodzaje', all: 'Wszystko',
    'kind.coffee': 'Kawa', 'kind.sweet': 'Słodkie', 'kind.food': 'Jedzenie', 'kind.evening': 'Wieczór', 'kind.culture': 'Kultura', 'kind.off': 'Zniżki', 'kind.more': 'Inne',
    only: 'Stać Cię', every: 'Nagrody', found: { one: '{count} nagroda', few: '{count} nagrody', many: '{count} nagród' }, free: 'gratis', missing: 'brakuje {points}', gone: 'Rozeszło się', forTap: 'za wizytę', yours: 'Masz ten kupon', left: 'jeszcze {time}',
    nothing: 'Nic takiego tu nie ma', nothingText: 'Skróć słowo albo zobacz wszystkie nagrody.', nothingMine: 'Jeszcze chwila', nothingMineText: 'Najbliżej jest „{title}”: brakuje {points}.', showAll: 'Pokaż wszystkie',
    noneHere: 'Na razie bez nagród', noneHereText: '{town}: pojawią się, gdy lokale dodadzą oferty.', there: 'Nagrody w Krakowie', otherTown: 'Zmień miejscowość', failed: 'Nagrody się nie wczytały', pointsFailed: 'Punkty się nie wczytały', again: 'Spróbujmy jeszcze raz.',
    take: 'Biorę za {points}', takeFree: 'Biorę', joinTake: 'Załóż konto i weź', tap: 'Stuknij w tym lokalu', openOther: 'Pokaż otwarty kupon', oneByOne: 'Następną weźmiesz, gdy użyjesz tego kuponu.', show: 'Pokaż kupon, {time}', venue: 'Zobacz lokal', until: 'Do {date}', few: { one: 'Została {count} sztuka', few: 'Zostały {count} sztuki', many: 'Zostało {count} sztuk' }, whole: 'Masz {have} z {cost}',
    offerGone: 'Tej nagrody już nie ma', offerGoneText: 'Lokal ją wyłączył. Zajrzyj do pozostałych.', toShop: 'Pokaż nagrody',
  },
  en: {
    title: 'Rewards', points: { one: 'point', other: 'points' }, afford: { one: 'You can afford {count} reward', other: 'You can afford {count} rewards' }, saving: '{points} to go until your first reward', earn: 'How to earn',
    stranger: 'Swap points for them', strangerText: `A first visit to a venue is ${FIRST} points straight away.`, join: 'Create an account',
    today: 'Picked for today', search: 'A reward or a venue', clear: 'Clear', kinds: 'Kinds', all: 'All',
    'kind.coffee': 'Coffee', 'kind.sweet': 'Sweet', 'kind.food': 'Food', 'kind.evening': 'Evening', 'kind.culture': 'Culture', 'kind.off': 'Discounts', 'kind.more': 'Other',
    only: 'You can afford', every: 'Rewards', found: { one: '{count} reward', other: '{count} rewards' }, free: 'free', missing: '{points} to go', gone: 'All gone', forTap: 'for a visit', yours: 'You have this coupon', left: '{time} left',
    nothing: 'Nothing like that here', nothingText: 'Try a shorter word or see all the rewards.', nothingMine: 'Nearly there', nothingMineText: 'The nearest one is “{title}”: {points} to go.', showAll: 'Show all',
    noneHere: 'No rewards for now', noneHereText: '{town}: they show up when venues add offers.', there: 'Rewards in Kraków', otherTown: 'Change town', failed: 'The rewards did not load', pointsFailed: 'Your points did not load', again: 'Let’s try again.',
    take: 'Take it for {points}', takeFree: 'Take it', joinTake: 'Create an account and take it', tap: 'Tap at this venue', openOther: 'Show the open coupon', oneByOne: 'You can take the next one after you use this coupon.', show: 'Show the coupon, {time}', venue: 'See the venue', until: 'Until {date}', few: { one: '{count} left', other: '{count} left' }, whole: 'You have {have} of {cost}',
    offerGone: 'This reward is gone', offerGoneText: 'The venue switched it off. Have a look at the others.', toShop: 'Show rewards',
  },
  it: {
    title: 'Premi', points: { one: 'punto', other: 'punti' }, afford: { one: 'Puoi permetterti {count} premio', other: 'Puoi permetterti {count} premi' }, saving: 'Al primo premio mancano {points}', earn: 'Come si fanno',
    stranger: 'Prendili con i punti', strangerText: `La prima visita in un locale vale subito ${FIRST} punti.`, join: 'Crea un account',
    today: 'Scelto per oggi', search: 'Un premio o un locale', clear: 'Cancella', kinds: 'Tipi', all: 'Tutto',
    'kind.coffee': 'Caffè', 'kind.sweet': 'Dolci', 'kind.food': 'Cibo', 'kind.evening': 'Sera', 'kind.culture': 'Cultura', 'kind.off': 'Sconti', 'kind.more': 'Altro',
    only: 'Alla tua portata', every: 'Premi', found: { one: '{count} premio', other: '{count} premi' }, free: 'gratis', missing: 'mancano {points}', gone: 'Finito', forTap: 'per una visita', yours: 'Hai già questo coupon', left: 'ancora {time}',
    nothing: 'Qui non c’è niente del genere', nothingText: 'Prova una parola più corta o guarda tutti i premi.', nothingMine: 'Ci sei quasi', nothingMineText: 'Il più vicino è “{title}”: mancano {points}.', showAll: 'Mostra tutti',
    noneHere: 'Per ora nessun premio', noneHereText: '{town}: arrivano quando i locali aggiungono offerte.', there: 'Premi a Cracovia', otherTown: 'Cambia località', failed: 'I premi non si sono caricati', pointsFailed: 'I punti non si sono caricati', again: 'Riproviamo.',
    take: 'Lo prendo per {points}', takeFree: 'Lo prendo', joinTake: 'Crea un account e prendilo', tap: 'Tocca in questo locale', openOther: 'Mostra il coupon aperto', oneByOne: 'Il prossimo lo prendi dopo aver usato questo coupon.', show: 'Mostra il coupon, {time}', venue: 'Vedi il locale', until: 'Fino al {date}', few: { one: 'Ne resta {count}', other: 'Ne restano {count}' }, whole: 'Hai {have} su {cost}',
    offerGone: 'Questo premio non c’è più', offerGoneText: 'Il locale l’ha tolto. Guarda gli altri.', toShop: 'Mostra i premi',
  },
});
