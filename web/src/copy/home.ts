import type { Locale } from '@tapi/api/contract';

/** A line break in a title is a real one. */
const pl = {
  meta: { title: 'TAPI: stuknij w miasto', description: 'Menu, oferta i punkty od razu po stuknięciu telefonem w stojak. Przewodnik po Krakowie, który odsłania się z każdą wizytą.' },
  title: 'Stuknij\nw miasto',
  lead: 'Przykładasz telefon do stojaka w krakowskim lokalu i masz jego menu, ofertę i punkty.',
  start: 'Spróbuj w przeglądarce',
  show: 'Zobacz, co pokaże telefon',
  hint: 'Bez instalowania i bez konta.',
  tap: {
    title: 'Jak to działa',
    lines: ['Przykładasz telefon.', 'Menu otwiera się samo.', 'Bierzesz kupon.'],
    body: 'Bez aplikacji też: wystarczy stuknąć albo zeskanować kod. Pierwsza wizyta w lokalu to {both} punktów, każda następna {visit}. Zamieniasz je na to, co daje lokal.',
  },
  see: {
    title: 'Kraków leży\nwe mgle',
    body: 'Znika wokół miejsc, które naprawdę odwiedzasz. Po paru tygodniach widać, którędy chodzisz.',
    label: 'Miejsca w TAPI', empty: 'Pierwsze lokale właśnie dołączają. Zajrzyj tu niedługo.',
  },
  plan: {
    title: 'Trzy odpowiedzi i masz\nplan na cały dzień',
    body: 'Trasa od trzech do pięciu miejsc, z godzinami. Co nie pasuje, wymieniasz jednym ruchem.',
    asks: [['Klimat', 'Spokojnie'], ['Pora', '10:00–22:00'], ['Tempo', 'Powoli']],
    sample: 'Przykładowy dzień',
    stops: ['Kawa na start', 'Coś słodkiego', 'Kolacja', 'Muzyka na koniec'],
  },
  friends: {
    title: 'Piątek, 19:00.\nDokąd idziemy?',
    body: 'Zakładasz wieczór i wysyłasz link. Każdy głosuje, a czat i zdjęcia są w jednym miejscu. Zdjęcia odsłaniają się dopiero następnego dnia.',
    votes: ['głos', 'głosy', 'głosów'] as [string, string, string],
    won: 'Idziemy tutaj',
  },
  venue: { title: 'Masz lokal?', body: 'Stojak na ladzie, menu w telefonie gościa, kupony i rezerwacje bez prowizji. Zaczynasz za 0 zł.', link: 'Zobacz, co dostajesz' },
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
  meta: { title: 'TAPI: tap the city', description: 'The menu, the offer and points the moment you tap your phone on a stand. A guide to Kraków that opens up with every visit.' },
  title: 'Tap into\nthe city',
  lead: 'Hold your phone to the stand in a Kraków venue and you have its menu, its offer and your points.',
  start: 'Try it in the browser',
  show: 'See what the phone shows',
  hint: 'Nothing to install, no account.',
  tap: {
    title: 'How it works',
    lines: ['Hold up your phone.', 'The menu opens itself.', 'Take the coupon.'],
    body: 'It works without the app too: just tap, or scan the code. Your first visit to a place is worth {both} points, every next one {visit}. Swap them for whatever the place gives.',
  },
  see: {
    title: 'Kraków lies\nunder fog',
    body: 'It lifts around the places you really visit. A few weeks in, you can see the paths you take.',
    label: 'Places on TAPI', empty: 'The first places are joining right now. Come back soon.',
  },
  plan: {
    title: 'Three answers and\nthe day is planned',
    body: 'A route of three to five places, with times. Swap whatever doesn’t suit you in one move.',
    asks: [['Mood', 'Laid-back'], ['Hours', '10:00–22:00'], ['Pace', 'Slow']],
    sample: 'A sample day',
    stops: ['Coffee to start', 'Something sweet', 'Dinner', 'Music to finish'],
  },
  friends: {
    title: 'Friday, 7 pm.\nWhere to?',
    body: 'Start an evening and send the link. Everyone votes, with the chat and the photos in one place. The photos are only revealed the next day.',
    votes: ['vote', 'votes', 'votes'],
    won: 'We’re going here',
  },
  venue: { title: 'Run a place?', body: 'A stand on the counter, your menu on the guest’s phone, coupons and bookings with no commission. You start for 0 zł.', link: 'See what you get' },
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
  meta: { title: 'TAPI: tocca la città', description: 'Menu, offerta e punti appena avvicini il telefono all’espositore. Una guida di Cracovia che si apre a ogni visita.' },
  title: 'Tocca\nla città',
  lead: 'Avvicini il telefono all’espositore di un locale di Cracovia e hai subito menu, offerta e punti.',
  start: 'Provala nel browser',
  show: 'Guarda cosa mostra il telefono',
  hint: 'Senza installare nulla e senza account.',
  tap: {
    title: 'Come funziona',
    lines: ['Avvicini il telefono.', 'Il menu si apre da solo.', 'Prendi il coupon.'],
    body: 'Anche senza app: basta un tocco o la scansione del codice. La prima visita in un locale vale {both} punti, ogni altra {visit}. Li scambi con quello che offre il locale.',
  },
  see: {
    title: 'Cracovia è\nnella nebbia',
    body: 'Si dirada intorno ai posti che visiti davvero. Dopo qualche settimana si vede dove passi.',
    label: 'Locali su TAPI', empty: 'I primi locali stanno arrivando. Torna tra poco.',
  },
  plan: {
    title: 'Tre risposte e la\ngiornata è pronta',
    body: 'Un percorso da tre a cinque posti, con gli orari. Quello che non ti va lo cambi con un gesto.',
    asks: [['Atmosfera', 'Con calma'], ['Orario', '10:00–22:00'], ['Ritmo', 'Lento']],
    sample: 'Una giornata d’esempio',
    stops: ['Caffè per iniziare', 'Qualcosa di dolce', 'Cena', 'Musica per finire'],
  },
  friends: {
    title: 'Venerdì, 19:00.\nDove si va?',
    body: 'Crei una serata e mandi il link. Votano tutti, con chat e foto in un unico posto. Le foto si svelano solo il giorno dopo.',
    votes: ['voto', 'voti', 'voti'],
    won: 'Andiamo qui',
  },
  venue: { title: 'Hai un locale?', body: 'Un espositore sul banco, il menu sul telefono del cliente, coupon e prenotazioni senza commissioni. Inizi con 0 zł.', link: 'Scopri cosa ottieni' },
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
