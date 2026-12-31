import { defineCopy } from '../../../i18n/core';

/** The steps one plays with. */
export const play = defineCopy({
  pl: {
    skip: 'Pomiń', next: 'Dalej', back: 'Wróć', scene: 'Krok {at} z {of}', sample: 'przykład', last: 'Do miasta', rainbow: 'Pokaż kroki',
    seekName: 'Miejsca', iceName: 'Mapa', tapName: 'Punkty', prizeName: 'Nagrody', sumName: 'Plan', voteName: 'Znajomi', seatsName: 'Stolik', shutName: 'Kapsuła',
    seekSay: 'Znajdź miejsce\nna dziś', seekDo: 'Następne miejsce',
    tapSay: 'Zbliż telefon,\nwpadną punkty', tapDo: 'Przyłóż telefon do stojaka', points: 'punktów za pierwszą wizytę',
    iceSay: 'Idź przez miasto,\na lód pęknie', iceDo: 'Rozbij lód',
    prizeSay: 'Zamień punkty\nna coś dobrego', prizeDo: 'Oderwij nagrodę', prizeWhat: 'Kawa gratis', prizeYours: 'Twoja!', prizePoints: 'punktów',
    sumSay: 'Ustaw kwotę,\na plan się ułoży', sumDo: 'Kwota na dzień',
    voteSay: 'Wybierzcie razem,\ngdzie dziś', voteDo: 'Twój głos', left: 'Głos na kawę', right: 'Głos na tort', votes: '{n} z {of}',
    seatsSay: 'Zajmij stolik\nbez dzwonienia', seatsDo: 'Ile osób przy stoliku', people: { one: 'osoba', few: 'osoby', many: 'osób' },
    shutSay: 'Zamknij ten dzień\nw kapsule czasu', shutDo: 'Zamknij kapsułę', shutUntil: 'Otworzysz ją',
    hi: 'Siemka', hiFirst: 'Miasto już na Ciebie czeka.', hiBack: 'Miło, że jesteś.', hiPin: 'Pinezka TAPI',
    start: 'Zaczynajmy', have: 'Mam już konto', biz: 'Prowadzę lokal', city: 'Od razu do miasta',
  },
  en: {
    skip: 'Skip', next: 'Next', back: 'Back', scene: 'Step {at} of {of}', sample: 'example', last: 'To the city', rainbow: 'Show the steps',
    seekName: 'Places', iceName: 'Map', tapName: 'Points', prizeName: 'Rewards', sumName: 'Plan', voteName: 'Friends', seatsName: 'Table', shutName: 'Capsule',
    seekSay: 'Find your place\nfor today', seekDo: 'Next place',
    tapSay: 'Hold it close,\npoints drop in', tapDo: 'Hold the phone to the stand', points: 'points for a first visit',
    iceSay: 'Walk the city\nand crack the ice', iceDo: 'Break the ice',
    prizeSay: 'Trade points for\nsomething good', prizeDo: 'Tear off the reward', prizeWhat: 'Free coffee', prizeYours: 'All yours!', prizePoints: 'points',
    sumSay: 'Set a budget,\nget a whole day', sumDo: 'Budget for the day',
    voteSay: 'Pick the place\nwith friends', voteDo: 'Your vote', left: 'Vote for coffee', right: 'Vote for cake', votes: '{n} of {of}',
    seatsSay: 'Book a table\nwithout calling', seatsDo: 'How many at the table', people: { one: 'person', other: 'people' },
    shutSay: 'Close this day in\na time capsule', shutDo: 'Close the capsule', shutUntil: 'You will open it on',
    hi: 'Hiya', hiFirst: 'The city is waiting for you.', hiBack: 'Good to see you.', hiPin: 'The TAPI pin',
    start: 'Let’s go', have: 'I have an account', biz: 'I run a venue', city: 'Straight to the city',
  },
  it: {
    skip: 'Salta', next: 'Avanti', back: 'Indietro', scene: 'Passo {at} di {of}', sample: 'esempio', last: 'In città', rainbow: 'Mostra i passi',
    seekName: 'Posti', iceName: 'Mappa', tapName: 'Punti', prizeName: 'Premi', sumName: 'Piano', voteName: 'Amici', seatsName: 'Tavolo', shutName: 'Capsula',
    seekSay: 'Trova il posto\ngiusto per oggi', seekDo: 'Il prossimo posto',
    tapSay: 'Avvicina il telefono,\narrivano i punti', tapDo: 'Avvicina il telefono all’espositore', points: 'punti per la prima visita',
    iceSay: 'Gira la città\ne rompi il ghiaccio', iceDo: 'Rompi il ghiaccio',
    prizeSay: 'Trasforma i punti\nin cose buone', prizeDo: 'Strappa il premio', prizeWhat: 'Caffè gratis', prizeYours: 'È tuo!', prizePoints: 'punti',
    sumSay: 'Scegli la cifra,\nil piano si fa da sé', sumDo: 'Cifra per la giornata',
    voteSay: 'Scegliete insieme\ndove andare', voteDo: 'Il tuo voto', left: 'Voto per il caffè', right: 'Voto per la torta', votes: '{n} su {of}',
    seatsSay: 'Prenota un tavolo\nsenza telefonare', seatsDo: 'Quanti siete al tavolo', people: { one: 'persona', other: 'persone' },
    shutSay: 'Chiudi la giornata\nin una capsula', shutDo: 'Chiudi la capsula', shutUntil: 'La aprirai il',
    hi: 'Ciao', hiFirst: 'La città ti aspetta.', hiBack: 'Che bello rivederti.', hiPin: 'Il segnaposto di TAPI',
    start: 'Si parte', have: 'Ho già un account', biz: 'Gestisco un locale', city: 'Subito in città',
  },
});

/** The account, one thing on the screen at a time. */
export const steps = defineCopy({
  pl: {
    mailHave: 'Miło, że wracasz', mailBiz: 'Teraz Ty', mailSample: 'ola@poczta.pl',
    mailBizSub: 'Zaloguj się, a {name} przejdzie w Twoje ręce po sprawdzeniu.', mailBizNew: 'Zaloguj się, a potem dodasz {name} krok po kroku.',
    nameAsk: 'Jak masz na imię?', nameSample: 'Ola', termsAsk: 'Jeszcze dwa ptaszki',
    hello: 'Cześć, {name}', saved: 'Punkty i kupony są już zapisywane.', again: 'Wszystko czeka tam, gdzie było.', toCity: 'Do miasta', toVenue: 'Do lokalu', go: 'Dalej', later: 'Pomiń na razie',
    townAsk: 'Gdzie jesteś?', townStay: 'Zostaję: {town}', townLabel: 'Wpisz miejscowość',
    likesAsk: 'Co lubisz?',
    faceAsk: 'Pokaż się znajomym', camera: 'Zrób zdjęcie', library: 'Z galerii',
    nickAsk: 'Po czym Cię znajdą?', nickSample: 'ola.krk', nickHint: 'Od {min} do {max} liter, cyfr, kropek i podkreśleń.', nickFree: '@{nick} jest wolny', nickTaken: 'Ten nick ktoś już ma.', nickLooking: 'Sprawdzam…',
    venueAsk: 'Jak nazywa się Twój lokal?', venueLabel: 'Nazwa lokalu', venueSample: 'Mleczna', venueNone: 'Nie ma go jeszcze w TAPI. Dodasz go w kilka minut.', venueAdd: 'Dodaj {name}', goGuide: 'Zaczynajmy', venueMine: 'To mój lokal', savedBiz: 'Konto gotowe. Jeszcze kilka słów o lokalu.',
    venueTaken: 'Ten lokal ma już właściciela. Jeśli to pomyłka, napisz do nas z Pomocy.',
  },
  en: {
    mailHave: 'Good to have you back', mailBiz: 'Now you', mailSample: 'kate@mail.com',
    mailBizSub: 'Sign in and {name} will be yours to run once we have checked it.', mailBizNew: 'Sign in, then add {name} step by step.',
    nameAsk: 'What’s your name?', nameSample: 'Kate', termsAsk: 'Two ticks to go',
    hello: 'Hi, {name}', saved: 'Your points and coupons are being kept from now on.', again: 'Everything is where you left it.', toCity: 'To the city', toVenue: 'To the venue', go: 'Next', later: 'Skip for now',
    townAsk: 'Where are you?', townStay: 'Stay in {town}', townLabel: 'Type a town',
    likesAsk: 'What do you like?',
    faceAsk: 'Show your friends a face', camera: 'Take a photo', library: 'From the gallery',
    nickAsk: 'How will friends find you?', nickSample: 'kate.krk', nickHint: '{min} to {max} letters, digits, dots and underscores.', nickFree: '@{nick} is free', nickTaken: 'Somebody already has this nick.', nickLooking: 'Checking…',
    venueAsk: 'What is your venue called?', venueLabel: 'Name of the venue', venueSample: 'Mleczna', venueNone: 'It is not on TAPI yet. You can add it in a few minutes.', venueAdd: 'Add {name}', goGuide: 'Let’s go', venueMine: 'This one is mine', savedBiz: 'Your account is ready. Just a few words about the venue.',
    venueTaken: 'This venue already has an owner. If that is a mistake, write to us from Help.',
  },
  it: {
    mailHave: 'Bello rivederti', mailBiz: 'Ora tocca a te', mailSample: 'anna@posta.it',
    mailBizSub: 'Accedi e {name} passerà a te dopo il nostro controllo.', mailBizNew: 'Accedi, poi aggiungi {name} passo dopo passo.',
    nameAsk: 'Come ti chiami?', nameSample: 'Anna', termsAsk: 'Ancora due spunte',
    hello: 'Ciao, {name}', saved: 'Da ora punti e coupon restano salvati.', again: 'Tutto è dove l’avevi lasciato.', toCity: 'Alla città', toVenue: 'Al locale', go: 'Avanti', later: 'Salta per ora',
    townAsk: 'Dove sei?', townStay: 'Resto a {town}', townLabel: 'Scrivi una località',
    likesAsk: 'Che cosa ti piace?',
    faceAsk: 'Fatti vedere dagli amici', camera: 'Scatta una foto', library: 'Dalla galleria',
    nickAsk: 'Come ti trovano gli amici?', nickSample: 'anna.bo', nickHint: 'Da {min} a {max} lettere, cifre, punti e trattini bassi.', nickFree: '@{nick} è libero', nickTaken: 'Questo nick è già di qualcuno.', nickLooking: 'Controllo…',
    venueAsk: 'Come si chiama il tuo locale?', venueLabel: 'Nome del locale', venueSample: 'Mleczna', venueNone: 'Non è ancora su TAPI. Puoi aggiungerlo in pochi minuti.', venueAdd: 'Aggiungi {name}', goGuide: 'Si parte', venueMine: 'È il mio', savedBiz: 'Account pronto. Ancora due parole sul locale.',
    venueTaken: 'Questo locale ha già un proprietario. Se è un errore, scrivici da Aiuto.',
  },
});

export const finish = defineCopy({
  pl: { guest: 'Przeglądasz jako gość. Zaloguj się, gdy zechcesz zbierać kupony.', signIn: 'Zaloguj', bye: 'Powodzenia. Miasto czeka.' },
  en: { guest: 'You are browsing as a guest. Sign in when you want to collect coupons.', signIn: 'Sign in', bye: 'Have fun. The city is waiting.' },
  it: { guest: 'Stai esplorando come ospite. Accedi quando vuoi raccogliere coupon.', signIn: 'Accedi', bye: 'Buon divertimento. La città ti aspetta.' },
});
