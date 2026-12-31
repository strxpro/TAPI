import type { Locale } from '@tapi/api/contract';

/** A line break in a title is a real one. */
const pl = {
  meta: { title: 'TAPI: stuknij w miasto', description: 'Menu, oferta i punkty od razu po stuknięciu telefonem w stojak. Przewodnik po mieście, które odkrywasz z każdą wizytą.' },
  title: 'Stuknij\nw miasto',
  lead: 'Przykładasz telefon w lokalu i od razu masz jego menu, ofertę i punkty.',
  start: 'Spróbuj w przeglądarce',
  show: 'Zobacz, co pokaże telefon',
  hint: 'Bez instalowania i bez konta.',
  pick: 'Wybierz miejsce',
  enter: 'Wejdź',
  see: {
    title: 'Na co masz\nochotę?', label: 'Rodzaje miejsc',
    kinds: { jedzenie: 'Jedzenie', kawa: 'Kawa', slodkie: 'Słodkie', wieczor: 'Wieczór', sklepy: 'Sklepy', kultura: 'Kultura' },
    nobody: 'Tu jeszcze nikogo nie ma. Pierwsze lokale właśnie dołączają.',
  },
  play: {
    title: 'Dotknij.\nTo działa.',
    tabs: ['Odkrywaj', 'W pobliżu', 'Skanuj'] as [string, string, string],
    say: ['Wejdź.\nDotknij okna, a otworzy się lokal i jego menu.', 'Rozbij lód.\nPrzesuń palcem po mapie. W aplikacji lód pęka tam, gdzie naprawdę bywasz.', 'Stuknij.\nPierwsza wizyta w lokalu to {both} punktów, każda następna {visit}. Bez aplikacji menu też się otworzy.'] as [string, string, string],
    menu: 'Menu', back: 'Wróć', found: 'odkryte', freeze: 'Zamroź', tap: 'Stuknij w stojak', points: 'punktów', visit: 'Pierwsza wizyta', again: 'Jeszcze raz',
    demo: 'Pokaz na wymyślonych lokalach. Nic się nie zapisuje.',
  },
  papers: [
    { word: 'Plan', body: 'Kwota, pora, nastrój. Trasa układa się sama.' },
    { word: 'Ekipa', body: 'Wysyłasz link, każdy głosuje i wiadomo, dokąd idziecie.' },
    { word: 'Kapsuła', body: 'Zamykacie w niej zdjęcia i głosówkę. Otworzy się w dniu, który wybierzecie.' },
    { word: 'Nagrody', body: 'Punkty z wizyt zamieniasz na to, co daje lokal.' },
  ],
  venue: { title: 'Masz lokal?', body: 'Stojak na ladzie, wizytówka w telefonie gościa, kupony i rezerwacje bez prowizji. Zaczynasz za 0 zł.', link: 'Zobacz, co dostajesz' },
  ask: {
    title: 'Pytania',
    items: [
      { q: 'Czy muszę coś instalować?', a: 'Nie. Stukasz albo skanujesz kod i menu otwiera się w przeglądarce. Aplikacja przydaje się do zbierania punktów, planów i wieczorów ze znajomymi.' },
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
  title: 'Tap into\nthe city',
  lead: 'Hold your phone to the stand in a venue and you have its menu, its offer and your points.',
  start: 'Try it in the browser',
  show: 'See what the phone shows',
  hint: 'Nothing to install, no account.',
  pick: 'Pick a place',
  enter: 'Go in',
  see: {
    title: 'What are you\nin the mood for?', label: 'Kinds of places',
    kinds: { jedzenie: 'Food', kawa: 'Coffee', slodkie: 'Sweet', wieczor: 'Evening', sklepy: 'Shops', kultura: 'Culture' },
    nobody: 'Nobody here yet. The first places are joining right now.',
  },
  play: {
    title: 'Touch it.\nIt works.',
    tabs: ['Discover', 'Nearby', 'Scan'],
    say: ['Go in.\nTouch the window and the place opens, with its menu.', 'Break the ice.\nRun a finger over the map. In the app the ice cracks where you really go.', 'Tap.\nYour first visit to a place is worth {both} points, every next one {visit}. The menu opens without the app too.'],
    menu: 'Menu', back: 'Back', found: 'found', freeze: 'Freeze', tap: 'Tap the stand', points: 'points', visit: 'First visit', again: 'Once more',
    demo: 'A demo with made-up places. Nothing is saved.',
  },
  papers: [
    { word: 'Plan', body: 'A budget, a time, a mood. The route puts itself together.' },
    { word: 'Crew', body: 'You send a link, everyone votes and you know where you’re going.' },
    { word: 'Capsule', body: 'Lock in photos and a voice note. It opens on the day you choose.' },
    { word: 'Rewards', body: 'Swap the points from your visits for whatever the place gives.' },
  ],
  venue: { title: 'Run a place?', body: 'A stand on the counter, your card on the guest’s phone, coupons and bookings with no commission. You start for 0 zł.', link: 'See what you get' },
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
  title: 'Tocca\nla città',
  lead: 'Avvicini il telefono all’espositore di un locale e hai subito menu, offerta e punti.',
  start: 'Provala nel browser',
  show: 'Guarda cosa mostra il telefono',
  hint: 'Senza installare nulla e senza account.',
  pick: 'Scegli un posto',
  enter: 'Entra',
  see: {
    title: 'Di cosa hai\nvoglia?', label: 'Tipi di locali',
    kinds: { jedzenie: 'Cibo', kawa: 'Caffè', slodkie: 'Dolci', wieczor: 'Sera', sklepy: 'Negozi', kultura: 'Cultura' },
    nobody: 'Qui non c’è ancora nessuno. I primi locali stanno arrivando.',
  },
  play: {
    title: 'Toccala.\nFunziona.',
    tabs: ['Scopri', 'Vicino', 'Scansiona'],
    say: ['Entra.\nTocca la finestra e si apre il locale con il suo menu.', 'Rompi il ghiaccio.\nPassa il dito sulla mappa. Nell’app il ghiaccio si rompe dove vai davvero.', 'Tocca.\nLa prima visita in un locale vale {both} punti, ogni altra {visit}. Il menu si apre anche senza app.'],
    menu: 'Menu', back: 'Indietro', found: 'scoperti', freeze: 'Congela', tap: 'Tocca l’espositore', points: 'punti', visit: 'Prima visita', again: 'Ancora',
    demo: 'Una prova con locali inventati. Non si salva nulla.',
  },
  papers: [
    { word: 'Piano', body: 'Budget, orario, atmosfera. Il percorso si compone da solo.' },
    { word: 'Gruppo', body: 'Mandi il link, votano tutti e si sa dove andare.' },
    { word: 'Capsula', body: 'Ci chiudete foto e un vocale. Si apre nel giorno che scegliete.' },
    { word: 'Premi', body: 'Scambi i punti delle visite con quello che offre il locale.' },
  ],
  venue: { title: 'Hai un locale?', body: 'Un espositore sul banco, il tuo biglietto sul telefono del cliente, coupon e prenotazioni senza commissioni. Inizi con 0 zł.', link: 'Scopri cosa ottieni' },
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
