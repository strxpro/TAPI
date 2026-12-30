import type { Locale } from '@tapi/api/contract';

/** The words on the phones that the site draws. They are pictures: a screen reader skips them. */
const pl = {
  now: 'Czwartek, 18:24 · Kazimierz', hello: 'Dobry wieczór', search: 'Szukaj lokalu, kuchni, wydarzenia',
  plan: 'Zaplanuj swój dzień', planBody: 'Trzy odpowiedzi i trasa gotowa', today: 'Dziś w mieście', near: 'Blisko ciebie',
  tabs: ['Odkrywaj', 'Mapa', 'Skanuj', 'Znajomi', 'Profil'],
  scan: 'Skanuj', scanTitle: 'Przyłóż do stojaka', scanBody: 'Górną krawędzią telefonu',
  open: 'Otwarte', coupon: 'Kupon', slide: 'Przesuń, żeby odebrać', menu: 'Menu', minutes: 'min',
  ready: 'Pokaż obsłudze', left: 'Kupon ważny jeszcze',
  firm: 'Dzisiaj u ciebie', tiles: ['Stuknięcia dziś', 'Kupony odebrane', 'Nowi goście', 'Wrócili'], tileNotes: ['dzisiaj', '7 dni', 'pierwsza wizyta', '7 dni'],
  chart: 'Stuknięcia · 7 dni', redeem: 'Odbierz nagrodę gościa', redeemBody: 'Skan kuponu albo kod', firmTabs: ['Dziś', 'Oferty', 'Wyniki', 'Lokal'], sample: 'Dane przykładowe',
};
const en: typeof pl = {
  now: 'Thursday, 18:24 · Kazimierz', hello: 'Good evening', search: 'Search places, food, events',
  plan: 'Plan your day', planBody: 'Three answers and the route is set', today: 'In the city today', near: 'Near you',
  tabs: ['Discover', 'Map', 'Scan', 'Friends', 'Profile'],
  scan: 'Scan', scanTitle: 'Hold it to the stand', scanBody: 'With the top edge of the phone',
  open: 'Open', coupon: 'Coupon', slide: 'Slide to claim', menu: 'Menu', minutes: 'min',
  ready: 'Show it to the staff', left: 'Coupon valid for another',
  firm: 'Your place today', tiles: ['Taps today', 'Coupons claimed', 'New guests', 'Came back'], tileNotes: ['today', '7 days', 'first visit', '7 days'],
  chart: 'Taps · 7 days', redeem: 'Redeem a guest’s reward', redeemBody: 'Scan the coupon or type the code', firmTabs: ['Today', 'Offers', 'Results', 'Venue'], sample: 'Sample data',
};
const it: typeof pl = {
  now: 'Giovedì, 18:24 · Kazimierz', hello: 'Buonasera', search: 'Cerca locali, cucina, eventi',
  plan: 'Pianifica la giornata', planBody: 'Tre risposte e il percorso è pronto', today: 'Oggi in città', near: 'Vicino a te',
  tabs: ['Scopri', 'Mappa', 'Scansiona', 'Amici', 'Profilo'],
  scan: 'Scansiona', scanTitle: 'Avvicinalo all’espositore', scanBody: 'Con il bordo superiore del telefono',
  open: 'Aperto', coupon: 'Coupon', slide: 'Scorri per ritirarlo', menu: 'Menu', minutes: 'min',
  ready: 'Mostralo al personale', left: 'Coupon valido ancora',
  firm: 'Oggi da te', tiles: ['Tocchi oggi', 'Coupon ritirati', 'Nuovi clienti', 'Tornati'], tileNotes: ['oggi', '7 giorni', 'prima visita', '7 giorni'],
  chart: 'Tocchi · 7 giorni', redeem: 'Ritira il premio del cliente', redeemBody: 'Scansiona il coupon o digita il codice', firmTabs: ['Oggi', 'Offerte', 'Risultati', 'Locale'], sample: 'Dati d’esempio',
};
export const screens: Record<Locale, typeof pl> = { pl, en, it };
