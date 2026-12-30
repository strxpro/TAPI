import type { Locale } from '@tapi/api/contract';

const pl = {
  meta: { title: 'TAPI: stuknij w stojak w lokalu', description: 'Menu, oferta i punkty od razu po stuknięciu telefonem w stojak. Przewodnik po Krakowie, który odsłania się z każdą wizytą.' },
  title: 'Stuknij w stojak. Masz menu, ofertę i punkty.',
  lead: 'TAPI to przewodnik po Krakowie, który odsłania się z każdą wizytą.',
  get: 'Pobierz TAPI',
  steps: {
    title: 'Jak to działa',
    items: [
      { title: 'Stukasz', body: 'Przyłóż telefon do stojaka na stoliku albo zeskanuj kod aparatem. Karta lokalu otwiera się także bez aplikacji.' },
      { title: 'Zbierasz', body: 'Za wizytę w aplikacji dostajesz {visit} punktów, a za pierwszą w danym lokalu jeszcze {first}.' },
      { title: 'Bierzesz', body: 'Punkty zamieniasz na kawę, deser albo inną ofertę lokalu. Kupon jest ważny {minutes} minut, obsługa potwierdza go na miejscu.' },
    ],
  },
  places: { title: 'Miejsca w TAPI', empty: 'Pierwsze lokale właśnie dołączają. Zajrzyj tu niedługo.' },
  more: {
    title: 'Miasto za mgłą',
    items: [
      { title: 'Mapa', body: 'Mgła znika wokół miejsc, które naprawdę odwiedzasz.' },
      { title: 'Plan dnia', body: 'Mówisz, na co masz ochotę. TAPI układa trasę z miejsc, które są wtedy otwarte.' },
      { title: 'Ekipa', body: 'Wspólny wieczór ma czat i głosowanie, dokąd iść. Zdjęcia odsłaniają się następnego dnia.' },
      { title: 'Rezerwacja', body: 'Stolik w trzech dotknięciach. Bez prowizji dla lokalu.' },
    ],
  },
  venue: { title: 'Prowadzisz lokal?', body: 'Zacznij za 0 zł. Bez umowy na rok i bez prowizji od rezerwacji.', link: 'Zobacz, co dostajesz' },
};

const en: typeof pl = {
  meta: { title: 'TAPI: tap the stand, see the menu', description: 'The menu, today’s offer and points the moment you tap your phone on a stand. A guide to Kraków that opens up with every visit.' },
  title: 'Tap the stand. Get the menu, the offer and points.',
  lead: 'TAPI is a guide to Kraków that opens up with every visit.',
  get: 'Get TAPI',
  steps: {
    title: 'How it works',
    items: [
      { title: 'Tap', body: 'Hold your phone to the stand on the table, or scan the code with your camera. The menu opens even without the app.' },
      { title: 'Collect', body: 'A visit in the app gives you {visit} points, and your first one in each place {first} more.' },
      { title: 'Take it', body: 'Swap points for a coffee, a dessert or whatever the place offers. A coupon lasts {minutes} minutes and the staff confirm it on the spot.' },
    ],
  },
  places: { title: 'Places on TAPI', empty: 'The first places are joining right now. Come back soon.' },
  more: {
    title: 'A city under fog',
    items: [
      { title: 'The map', body: 'The fog lifts around the places you really visit.' },
      { title: 'A day plan', body: 'Say what you feel like. TAPI puts together a route of places that will be open.' },
      { title: 'Your crew', body: 'A night out has its own chat and a vote on where to go. The photos unlock the next day.' },
      { title: 'Booking', body: 'A table in three taps. The venue pays no commission.' },
    ],
  },
  venue: { title: 'Run a place?', body: 'Start for 0 zł. No yearly contract, no commission on bookings.', link: 'See what you get' },
};

const it: typeof pl = {
  meta: { title: 'TAPI: tocca l’espositore, vedi il menu', description: 'Menu, offerta del giorno e punti appena avvicini il telefono all’espositore. La guida di Cracovia che si svela a ogni visita.' },
  title: 'Tocca l’espositore. Hai menu, offerta e punti.',
  lead: 'TAPI è la guida di Cracovia che si svela a ogni visita.',
  get: 'Scarica TAPI',
  steps: {
    title: 'Come funziona',
    items: [
      { title: 'Tocchi', body: 'Avvicina il telefono all’espositore sul tavolo o inquadra il codice con la fotocamera. Il menu si apre anche senza app.' },
      { title: 'Raccogli', body: 'Ogni visita nell’app vale {visit} punti, la prima in ogni locale {first} in più.' },
      { title: 'Prendi', body: 'Usa i punti per un caffè, un dolce o un’altra offerta del locale. Il coupon vale {minutes} minuti e lo conferma il personale.' },
    ],
  },
  places: { title: 'I locali su TAPI', empty: 'I primi locali stanno arrivando. Torna presto.' },
  more: {
    title: 'Una città nella nebbia',
    items: [
      { title: 'La mappa', body: 'La nebbia si dirada intorno ai posti che visiti davvero.' },
      { title: 'L’itinerario', body: 'Dici di cosa hai voglia e TAPI compone un percorso con locali aperti a quell’ora.' },
      { title: 'La squadra', body: 'Ogni serata ha una chat e il voto su dove andare. Il giorno dopo si svelano le foto.' },
      { title: 'Prenotazioni', body: 'Un tavolo in tre tocchi. Il locale non paga commissioni.' },
    ],
  },
  venue: { title: 'Hai un locale?', body: 'Inizi con 0 zł. Nessun vincolo annuale e nessuna commissione sulle prenotazioni.', link: 'Scopri cosa ottieni' },
};

export const home: Record<Locale, typeof pl> = { pl, en, it };
