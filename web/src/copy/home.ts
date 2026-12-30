import type { Locale } from '@tapi/api/contract';

/** A line break in a title is a real one: the letters fill the width of the screen line by line. */
const pl = {
  meta: { title: 'TAPI: stuknij w miasto', description: 'Menu, oferta i punkty od razu po stuknięciu telefonem w stojak. Przewodnik po Krakowie, który odsłania się z każdą wizytą.' },
  title: 'Stuknij\nw miasto',
  lead: 'Przykładasz telefon do stojaka w krakowskim lokalu i masz jego menu, ofertę i punkty.',
  start: 'Spróbuj teraz',
  places: { label: 'Miejsca w TAPI', draw: 'Nie wiem', drawHelp: 'Wylosuj jedno miejsce', empty: 'Pierwsze lokale właśnie dołączają. Zajrzyj tu niedługo.' },
  tap: { word: 'Zbliż', body: 'Telefon do stojaka i karta lokalu otwiera się sama. Bez aplikacji też.' },
  get: { word: 'Zgarnij', body: 'Pierwsza wizyta w lokalu to {both} punktów, każda następna {visit}. Zamieniasz je na to, co daje lokal.', stamp: 'wizyta' },
  see: { word: 'Odkryj', body: 'Kraków leży we mgle. Znika wokół miejsc, które naprawdę odwiedzasz.' },
  end: {
    open: 'Otwórz', openBody: 'TAPI działa już w przeglądarce telefonu.',
    show: 'Spróbuj', showBody: 'Zobacz, co pokaże telefon po stuknięciu.',
    soon: 'W App Store i Google Play jeszcze nas nie ma.', stores: 'TAPI jest w App Store i Google Play.',
  },
  venue: { title: 'Masz\nlokal?', body: 'Zacznij za 0 zł', link: 'Zobacz, co dostajesz' },
};

const en: typeof pl = {
  meta: { title: 'TAPI: tap the city', description: 'The menu, the offer and points the moment you tap your phone on a stand. A guide to Kraków that opens up with every visit.' },
  title: 'Tap\nthe city',
  lead: 'Hold your phone to the stand in a Kraków venue and you have its menu, its offer and your points.',
  start: 'Try it now',
  places: { label: 'Places on TAPI', draw: 'Surprise me', drawHelp: 'Draw one place', empty: 'The first places are joining right now. Come back soon.' },
  tap: { word: 'Hold it', body: 'Phone to the stand, and the venue’s menu opens by itself. Even without the app.' },
  get: { word: 'Collect', body: 'Your first visit to a place is worth {both} points, every next one {visit}. Swap them for whatever the place gives.', stamp: 'visit' },
  see: { word: 'Uncover', body: 'Kraków lies under fog. It lifts around the places you really visit.' },
  end: {
    open: 'Open', openBody: 'TAPI already works in your phone’s browser.',
    show: 'Try it', showBody: 'See what a phone shows after a tap.',
    soon: 'Not in the App Store or on Google Play yet.', stores: 'TAPI is on the App Store and Google Play.',
  },
  venue: { title: 'Run a\nplace?', body: 'Start for 0 zł', link: 'See what you get' },
};

const it: typeof pl = {
  meta: { title: 'TAPI: tocca la città', description: 'Menu, offerta e punti appena avvicini il telefono all’espositore. Una guida di Cracovia che si apre a ogni visita.' },
  title: 'Tocca\nla città',
  lead: 'Avvicini il telefono all’espositore di un locale di Cracovia e hai subito menu, offerta e punti.',
  start: 'Provala ora',
  places: { label: 'Locali su TAPI', draw: 'Scegli tu', drawHelp: 'Estrai un locale a caso', empty: 'I primi locali stanno arrivando. Torna tra poco.' },
  tap: { word: 'Avvicina', body: 'Il telefono all’espositore, e il menu del locale si apre da solo. Anche senza app.' },
  get: { word: 'Raccogli', body: 'La prima visita in un locale vale {both} punti, ogni altra {visit}. Li scambi con quello che offre il locale.', stamp: 'visita' },
  see: { word: 'Scopri', body: 'Cracovia è nella nebbia. Si dirada intorno ai posti che visiti davvero.' },
  end: {
    open: 'Apri', openBody: 'TAPI funziona già nel browser del telefono.',
    show: 'Prova', showBody: 'Guarda cosa mostra il telefono dopo un tocco.',
    soon: 'Non è ancora su App Store e Google Play.', stores: 'TAPI è su App Store e Google Play.',
  },
  venue: { title: 'Hai un\nlocale?', body: 'Inizia con 0 zł', link: 'Scopri cosa ottieni' },
};

export const home: Record<Locale, typeof pl> = { pl, en, it };
