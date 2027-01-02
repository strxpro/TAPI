import type { Locale } from '@tapi/api/contract';

/** A line break in a title is a real one. */
const pl = {
  meta: { title: 'TAPI: stuknij w miasto', description: 'Menu, oferta i punkty od razu po stuknięciu telefonem w stojak. Przewodnik po mieście, które odkrywasz z każdą wizytą.' },
  /** The last word stands as large as the screen, and a pin with a place in it is the dot of its „i”. */
  title: ['Stuknij w', 'miasto'] as [before: string, word: string],
  lead: 'Zbliż telefon do znaczka TAPI przy kasie. Od razu masz menu, kupony i punkty.',
  start: 'Otwórz aplikację',
  show: 'Zobacz aplikację',
  hint: 'Bez instalowania i bez konta.',
  next: 'Następne miejsce',
  enter: 'Wejdź',
  see: {
    title: 'Na co masz\nochotę?',
    kinds: { jedzenie: 'Jedzenie', kawa: 'Kawa', slodkie: 'Słodkie', wieczor: 'Wieczór', sklepy: 'Sklepy', kultura: 'Kultura' },
    nobody: 'Tu jeszcze nikogo nie ma. Pierwsze lokale właśnie dołączają.',
  },
  app: {
    label: 'TAPI w telefonie',
    how: 'Stuknij w menu telefonu, a zmieni się ekran.', howApp: 'Stuknij w menu telefonu, a zmieni się ekran. Stuknięcie wyżej otworzy aplikację.', enter: 'Wejdź: Siorb',
    say: {
      odkrywaj: ['Znajdź miejsce\nna dziś', 'Przesuwasz palcem, aż coś wpadnie Ci w oko.'],
      lokal: ['Wejdź\ndo środka', 'Menu, godziny, trasa i stolik w jednym miejscu.'],
      mapa: ['Zobacz,\nco jest blisko', 'Mapa pokazuje lokale wokół Ciebie i prowadzi na miejsce.'],
      skanuj: ['Zbieraj punkty\nprzy kasie', 'Pierwsza wizyta w lokalu to {first} punktów, każda następna {visit}.'],
      znajomi: ['Wybierzcie razem,\ngdzie dziś', 'Znajomy pokazał, gdzie jest? Stukasz „Idę tam” i gotowe.'],
      profil: ['Miej wszystko\npod ręką', 'Nagrody, kupony, stoliki i zapisane miejsca.'],
    } as Record<'odkrywaj' | 'lokal' | 'mapa' | 'skanuj' | 'znajomi' | 'profil', [title: string, body: string]>,
  },
  papers: [
    { word: 'Plan', body: 'Podajesz kwotę i porę. Trasa na cały dzień układa się sama.' },
    { word: 'Grupa', body: 'Wysyłasz link, każdy głosuje i wiadomo, dokąd idziecie.' },
    { word: 'Kapsuła', body: 'Zamykacie w niej zdjęcia i słowa. Otworzycie ją razem za jakiś czas.' },
  ] as { word: string; body: string }[],
  venue: { title: 'Masz lokal?', body: 'Stojak na ladzie, wizytówka w telefonie gościa, kupony i rezerwacje bez prowizji. Zaczynasz za 0 zł.', link: 'Zobacz, co dostajesz' },
  ask: {
    title: 'Pytania',
    items: [
      { q: 'Czy muszę coś instalować?', a: 'Nie. Stukasz albo skanujesz kod i menu otwiera się w przeglądarce. Aplikacja przydaje się do punktów, planów dnia i wieczorów ze znajomymi.' },
      { q: 'Czy to coś kosztuje?', a: 'Dla gości TAPI jest za darmo. Płacą lokale, które chcą więcej niż podstawową wizytówkę.' },
      { q: 'Za co są punkty?', a: 'Tylko za wizytę, czyli stuknięcie w stojak na miejscu. Nigdy za opinię, ani u nas, ani w Google.' },
      { q: 'Co wie o mnie lokal?', a: 'Widzi liczby: ile osób przyszło i ile wróciło. Twoje imię poznaje dopiero przy rezerwacji albo kuponie.' },
      { q: 'Czy trzeba włączyć lokalizację?', a: 'Nie. Bez niej nie pokażemy odległości, reszta działa. Położenia nie zapisujemy.' },
    ],
    more: 'Więcej odpowiedzi',
  },
  end: {
    title: 'Miasto czeka\nza rogiem',
    soon: 'W App Store i Google Play jeszcze nas nie ma, w przeglądarce działa już całość.', stores: 'TAPI jest w App Store i Google Play.', plain: 'W App Store i Google Play jeszcze nas nie ma.',
  },
};

const en: typeof pl = {
  meta: { title: 'TAPI: tap the city', description: 'The menu, the offer and points the moment you tap your phone on a stand. A guide to a city you uncover with every visit.' },
  title: ['Tap into the', 'city'],
  lead: 'Hold your phone to the TAPI sign at the counter. The menu, coupons and points are there at once.',
  start: 'Open the app',
  show: 'See the app',
  hint: 'Nothing to install, no account.',
  next: 'Next place',
  enter: 'Go in',
  see: {
    title: 'What are you\nin the mood for?',
    kinds: { jedzenie: 'Food', kawa: 'Coffee', slodkie: 'Sweet', wieczor: 'Evening', sklepy: 'Shops', kultura: 'Culture' },
    nobody: 'Nobody here yet. The first places are joining right now.',
  },
  app: {
    label: 'TAPI on your phone',
    how: 'Tap the menu on the phone to change the screen.', howApp: 'Tap the menu on the phone to change the screen. Tap above it to open the app.', enter: 'Go in: Siorb',
    say: {
      odkrywaj: ['Find your place\nfor today', 'Swipe until something catches your eye.'],
      lokal: ['Step\ninside', 'The menu, opening hours, the way there and a table, all in one place.'],
      mapa: ['See what’s\nclose by', 'The map shows the venues around you and takes you there.'],
      skanuj: ['Collect points\nat the till', 'A first visit to a venue is worth {first} points, every next one {visit}.'],
      znajomi: ['Pick the place\nwith friends', 'A friend shows where they are? Tap “I’m coming” and it’s settled.'],
      profil: ['Keep it all\nto hand', 'Rewards, coupons, tables and saved places.'],
    },
  },
  papers: [
    { word: 'Plan', body: 'You give a budget and a time. A route for the whole day puts itself together.' },
    { word: 'Group', body: 'You send a link, everyone votes and you know where you’re going.' },
    { word: 'Capsule', body: 'You lock in photos and words, and open them together some time later.' },
  ],
  venue: { title: 'Run a place?', body: 'A stand on the counter, your page on the guest’s phone, coupons and bookings with no commission. You start for 0 zł.', link: 'See what you get' },
  ask: {
    title: 'Questions',
    items: [
      { q: 'Do I have to install anything?', a: 'No. Tap or scan the code and the menu opens in your browser. The app is there for collecting points, plans and evenings with friends.' },
      { q: 'Does it cost anything?', a: 'TAPI is free for guests. Venues pay if they want more than the basic page.' },
      { q: 'What earns points?', a: 'Only a visit, which means tapping the stand on the spot. Never a review, neither here nor on Google.' },
      { q: 'What does the venue know about me?', a: 'It sees numbers: how many people came and how many returned. It learns your first name only with a booking or a coupon.' },
      { q: 'Do I need to turn on location?', a: 'No. Without it we can’t show distances, everything else works. We don’t store where you are.' },
    ],
    more: 'More answers',
  },
  end: {
    title: 'The city is\naround the corner',
    soon: 'Not in the App Store or on Google Play yet, but all of it already runs in the browser.', stores: 'TAPI is on the App Store and Google Play.', plain: 'Not in the App Store or on Google Play yet.',
  },
};

const it: typeof pl = {
  meta: { title: 'TAPI: tocca la città', description: 'Menu, offerta e punti appena avvicini il telefono all’espositore. Una guida della città che scopri a ogni visita.' },
  title: ['Tocca la', 'città'],
  lead: 'Avvicina il telefono al segno TAPI alla cassa. Hai subito menu, coupon e punti.',
  start: 'Apri l’app',
  show: 'Guarda l’app',
  hint: 'Senza installare nulla e senza account.',
  next: 'Il prossimo posto',
  enter: 'Entra',
  see: {
    title: 'Di cosa hai\nvoglia?',
    kinds: { jedzenie: 'Cibo', kawa: 'Caffè', slodkie: 'Dolci', wieczor: 'Sera', sklepy: 'Negozi', kultura: 'Cultura' },
    nobody: 'Qui non c’è ancora nessuno. I primi locali stanno arrivando.',
  },
  app: {
    label: 'TAPI sul telefono',
    how: 'Tocca il menu del telefono per cambiare schermata.', howApp: 'Tocca il menu del telefono per cambiare schermata. Un tocco più in alto apre l’app.', enter: 'Entra: Siorb',
    say: {
      odkrywaj: ['Trova il posto\ngiusto per oggi', 'Scorri finché qualcosa non ti colpisce.'],
      lokal: ['Entra\na vedere', 'Menu, orari, strada e tavolo, tutto in un posto.'],
      mapa: ['Guarda\ncosa c’è vicino', 'La mappa mostra i locali intorno a te e ti porta sul posto.'],
      skanuj: ['Raccogli punti\nalla cassa', 'La prima visita in un locale vale {first} punti, ogni altra {visit}.'],
      znajomi: ['Scegliete insieme\ndove andare', 'Un amico ti mostra dov’è? Tocchi «Arrivo» ed è fatta.'],
      profil: ['Tieni tutto\na portata di mano', 'Premi, coupon, tavoli e posti salvati.'],
    },
  },
  papers: [
    { word: 'Itinerario', body: 'Dici quanto vuoi spendere e quando. Il percorso della giornata si compone da solo.' },
    { word: 'Gruppo', body: 'Mandi il link, votano tutti e si sa dove andare.' },
    { word: 'Capsula', body: 'Ci chiudete foto e parole. La aprite insieme più avanti.' },
  ],
  venue: { title: 'Hai un locale?', body: 'Un espositore sul banco, la tua scheda sul telefono del cliente, coupon e prenotazioni senza commissioni. Inizi con 0 zł.', link: 'Scopri cosa ottieni' },
  ask: {
    title: 'Domande',
    items: [
      { q: 'Devo installare qualcosa?', a: 'No. Un tocco o una scansione e il menu si apre nel browser. L’app serve per raccogliere punti, fare piani e organizzare serate con gli amici.' },
      { q: 'Costa qualcosa?', a: 'Per i clienti TAPI è gratis. Pagano i locali che vogliono più della scheda di base.' },
      { q: 'Come si guadagnano i punti?', a: 'Solo con una visita, cioè toccando l’espositore sul posto. Mai per una recensione, né qui né su Google.' },
      { q: 'Cosa sa di me il locale?', a: 'Vede i numeri: quante persone sono venute e quante sono tornate. Il tuo nome lo conosce solo con una prenotazione o un coupon.' },
      { q: 'Devo attivare la posizione?', a: 'No. Senza non mostriamo le distanze, il resto funziona. Non salviamo dove ti trovi.' },
    ],
    more: 'Altre risposte',
  },
  end: {
    title: 'La città è\ndietro l’angolo',
    soon: 'Non è ancora su App Store e Google Play, ma nel browser funziona già tutto.', stores: 'TAPI è su App Store e Google Play.', plain: 'Non è ancora su App Store e Google Play.',
  },
};

export const home: Record<Locale, typeof pl> = { pl, en, it };
