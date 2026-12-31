import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    title: 'Dzisiaj u ciebie',
    // the big card
    redeem: 'Odbierz nagrodę gościa', redeemText: 'Skan kuponu albo kod. Dwa dotknięcia, bez papierologii.',
    // the four numbers
    scans: 'Skany dziś', used: 'Kupony odebrane', fresh: 'Nowi goście', booked: 'Goście z rezerwacji',
    scansToday: { one: 'skan dziś', few: 'skany dziś', many: 'skanów dziś' }, scansWord: { one: '{count} skan', few: '{count} skany', many: '{count} skanów' },
    weekAgo: 'tydzień temu {count}', held: { one: '{count} czeka u gościa', few: '{count} czekają u gości', many: '{count} czeka u gości' },
    waiting: 'Czekamy na pierwszy skan',
    // the week and the feed
    week: 'Skany · 7 dni', today: 'dziś', live: 'Na żywo', quiet: 'Dziś jeszcze cicho. Pierwszy skan zobaczysz tu od razu.',
    first_tap: 'Nowa osoba, pierwszy skan', tap: 'Skan', claim: 'Gość wziął kupon', story: 'Relacja opublikowana', coupon: 'Kupon odebrany', booking: 'Rezerwacja', review: 'Nowa opinia',
    // open or not
    open: 'Otwarte', until: 'Otwarte do {time}', from: 'Otwieramy o {time}', shut: 'O tej porze zamknięte', closed: 'Zamknięte dziś', noHours: 'Bez godzin otwarcia', venueSwitch: 'Lokal jest dziś otwarty',
    results: 'Zobacz wyniki', plan: 'Plan {plan}', change: 'Zmień lokal, teraz: {name}',
    stay: { one: 'Zostaje {count} rezerwacja', few: 'Zostają {count} rezerwacje', many: 'Zostaje {count} rezerwacji' }, stayText: 'Zobacz, kto ma przyjść.',
    bookings: { one: '{count} rezerwacja', few: '{count} rezerwacje', many: '{count} rezerwacji' }, next: 'następna {time}',
    city: 'Na miasto', mine: 'Moje lokale', addVenue: 'Dodaj lokal', none: 'Masz lokal?', noneText: 'Znajdź go na liście albo dodaj. Resztę ustawisz tutaj.', find: 'Znajdź swoją firmę',
    oldData: 'Bez sieci. To ostatnie, co wiemy.',
  },
  en: {
    title: 'Today at your place',
    redeem: 'Redeem a guest reward', redeemText: 'Scan the coupon or type the code. Two taps, no paperwork.',
    scans: 'Scans today', used: 'Coupons redeemed', fresh: 'New guests', booked: 'Guests with a booking',
    scansToday: { one: 'scan today', other: 'scans today' }, scansWord: { one: '{count} scan', other: '{count} scans' },
    weekAgo: 'a week ago {count}', held: { one: '{count} with a guest', other: '{count} with guests' },
    waiting: 'Waiting for the first scan',
    week: 'Scans · 7 days', today: 'today', live: 'Live', quiet: 'Quiet so far. The first scan shows up here at once.',
    first_tap: 'Someone new, first scan', tap: 'Scan', claim: 'A guest took a coupon', story: 'Story published', coupon: 'Coupon redeemed', booking: 'Booking', review: 'New review',
    open: 'Open', until: 'Open until {time}', from: 'Opens at {time}', shut: 'Closed at this hour', closed: 'Closed today', noHours: 'No opening hours', venueSwitch: 'The venue is open today',
    results: 'See the results', plan: '{plan} plan', change: 'Change venue, now: {name}',
    stay: { one: '{count} booking stays', other: '{count} bookings stay' }, stayText: 'See who is coming.',
    bookings: { one: '{count} booking', other: '{count} bookings' }, next: 'next at {time}',
    city: 'To the city', mine: 'My venues', addVenue: 'Add a venue', none: 'Run a venue?', noneText: 'Find it on the list or add it. The rest happens here.', find: 'Find your business',
    oldData: 'No connection. This is the last we know.',
  },
  it: {
    title: 'Oggi da te',
    redeem: 'Riscatta un premio', redeemText: 'Scansiona il coupon o scrivi il codice. Due tocchi, zero carta.',
    scans: 'Scansioni oggi', used: 'Coupon riscattati', fresh: 'Nuovi ospiti', booked: 'Ospiti prenotati',
    scansToday: { one: 'scansione oggi', other: 'scansioni oggi' }, scansWord: { one: '{count} scansione', other: '{count} scansioni' },
    weekAgo: 'una settimana fa {count}', held: { one: '{count} in mano a un ospite', other: '{count} in mano agli ospiti' },
    waiting: 'In attesa della prima scansione',
    week: 'Scansioni · 7 giorni', today: 'oggi', live: 'Dal vivo', quiet: 'Ancora tranquillo. La prima scansione appare subito qui.',
    first_tap: 'Una persona nuova, prima scansione', tap: 'Scansione', claim: 'Un ospite ha preso un coupon', story: 'Storia pubblicata', coupon: 'Coupon riscattato', booking: 'Prenotazione', review: 'Nuova recensione',
    open: 'Aperto', until: 'Aperto fino alle {time}', from: 'Apre alle {time}', shut: 'Chiuso a quest’ora', closed: 'Chiuso oggi', noHours: 'Senza orari', venueSwitch: 'Oggi il locale è aperto',
    results: 'Vedi i risultati', plan: 'Piano {plan}', change: 'Cambia locale, ora: {name}',
    stay: { one: '{count} prenotazione resta', other: '{count} prenotazioni restano' }, stayText: 'Guarda chi deve venire.',
    bookings: { one: '{count} prenotazione', other: '{count} prenotazioni' }, next: 'prossima alle {time}',
    city: 'In città', mine: 'I miei locali', addVenue: 'Aggiungi un locale', none: 'Hai un locale?', noneText: 'Trovalo nella lista o aggiungilo. Il resto si fa qui.', find: 'Trova la tua attività',
    oldData: 'Niente rete. Questo è l’ultimo stato noto.',
  },
});
