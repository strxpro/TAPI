import { defineCopy } from '../../../i18n/core';

/** The steps one plays with. */
export const play = defineCopy({
  pl: {
    skip: 'Pomiń', next: 'Dalej', back: 'Wróć', scene: 'Krok {at} z {of}', sample: 'przykład', last: 'Do miasta',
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
    skip: 'Skip', next: 'Next', back: 'Back', scene: 'Step {at} of {of}', sample: 'example', last: 'To the city',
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
    skip: 'Salta', next: 'Avanti', back: 'Indietro', scene: 'Passo {at} di {of}', sample: 'esempio', last: 'In città',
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
    mailFirst: 'Twój e-mail', mailHave: 'Miło, że wracasz', mailBiz: 'Teraz Ty', mailSample: 'ola@poczta.pl',
    mailBizSub: 'Zaloguj się, a {name} przejdzie w Twoje ręce po sprawdzeniu.', mailBizNew: 'Zaloguj się, a potem dodasz {name} krok po kroku.',
    newHere: 'Tego adresu jeszcze nie znamy, więc zakładamy nowe konto.',
    nameAsk: 'Jak masz na imię?', nameSample: 'Ola', termsAsk: 'Jeszcze dwa ptaszki',
    hello: 'Cześć, {name}', saved: 'Punkty i kupony są już zapisywane.', again: 'Wszystko czeka tam, gdzie było.', toCity: 'Do miasta', toVenue: 'Do lokalu', go: 'Dalej', later: 'Pomiń na razie',
    townAsk: 'Gdzie jesteś?', townHint: 'Zmienisz to w każdej chwili u góry ekranu.', townStay: 'Zostaję: {town}', townPlaceholder: 'Kraków', townLabel: 'Wpisz miejscowość',
    likesAsk: 'Co lubisz?', likesHint: 'Tym zaczniemy na pierwszym ekranie.', likesCount: { one: 'Wybrane: {count}', few: 'Wybrane: {count}', many: 'Wybrane: {count}' },
    faceAsk: 'Pokaż się znajomym', camera: 'Zrób zdjęcie', library: 'Z galerii', faceDone: 'Dobrze wyglądasz', faceOther: 'Inne zdjęcie',
    nickAsk: 'Po czym Cię znajdą?', nickLabel: 'Nick', nickSample: 'ola.krk', nickHint: 'Od {min} do {max} liter, cyfr, kropek i podkreśleń.', nickFree: '@{nick} jest wolny', nickTaken: 'Ten nick ktoś już ma.', nickLooking: 'Sprawdzam…', nickKeep: 'Biorę ten nick',
    venueAsk: 'Jak nazywa się Twój lokal?', venueLabel: 'Nazwa lokalu', venueSample: 'Mleczna', venueNone: 'Nie ma go jeszcze w TAPI. Dodasz go w kilka minut.', venueAdd: 'Dodaj {name}', goGuide: 'Zaczynajmy', venueMine: 'To mój lokal', savedBiz: 'Konto gotowe. Jeszcze kilka słów o lokalu.', venueOther: 'To nie ten, dodaję nowy',
    venueTaken: 'Ten lokal ma już właściciela. Jeśli to pomyłka, napisz do nas z Pomocy.', photoWait: 'Wgrywam zdjęcie…',
  },
  en: {
    mailFirst: 'Your e-mail', mailHave: 'Good to have you back', mailBiz: 'Now you', mailSample: 'kate@mail.com',
    mailBizSub: 'Sign in and {name} will be yours to run once we have checked it.', mailBizNew: 'Sign in, then add {name} step by step.',
    newHere: 'We don’t know this address yet, so this is a new account.',
    nameAsk: 'What’s your name?', nameSample: 'Kate', termsAsk: 'Two ticks to go',
    hello: 'Hi, {name}', saved: 'Your points and coupons are being kept from now on.', again: 'Everything is where you left it.', toCity: 'To the city', toVenue: 'To the venue', go: 'Next', later: 'Skip for now',
    townAsk: 'Where are you?', townHint: 'You can change it any time at the top of the screen.', townStay: 'Stay in {town}', townPlaceholder: 'Krakow', townLabel: 'Type a town',
    likesAsk: 'What do you like?', likesHint: 'Your first screen starts with it.', likesCount: { one: 'Chosen: {count}', other: 'Chosen: {count}' },
    faceAsk: 'Show your friends a face', camera: 'Take a photo', library: 'From the gallery', faceDone: 'Looking good', faceOther: 'Another photo',
    nickAsk: 'How will friends find you?', nickLabel: 'Nick', nickSample: 'kate.krk', nickHint: '{min} to {max} letters, digits, dots and underscores.', nickFree: '@{nick} is free', nickTaken: 'Somebody already has this nick.', nickLooking: 'Checking…', nickKeep: 'Take this nick',
    venueAsk: 'What is your venue called?', venueLabel: 'Name of the venue', venueSample: 'Mleczna', venueNone: 'It is not on TAPI yet. You can add it in a few minutes.', venueAdd: 'Add {name}', goGuide: 'Let’s go', venueMine: 'This one is mine', savedBiz: 'Your account is ready. Just a few words about the venue.', venueOther: 'Not this one, add a new venue',
    venueTaken: 'This venue already has an owner. If that is a mistake, write to us from Help.', photoWait: 'Uploading the photo…',
  },
  it: {
    mailFirst: 'La tua e-mail', mailHave: 'Bello rivederti', mailBiz: 'Ora tocca a te', mailSample: 'anna@posta.it',
    mailBizSub: 'Accedi e {name} passerà a te dopo il nostro controllo.', mailBizNew: 'Accedi, poi aggiungi {name} passo dopo passo.',
    newHere: 'Non conosciamo ancora questo indirizzo, quindi creiamo un nuovo account.',
    nameAsk: 'Come ti chiami?', nameSample: 'Anna', termsAsk: 'Ancora due spunte',
    hello: 'Ciao, {name}', saved: 'Da ora punti e coupon restano salvati.', again: 'Tutto è dove l’avevi lasciato.', toCity: 'Alla città', toVenue: 'Al locale', go: 'Avanti', later: 'Salta per ora',
    townAsk: 'Dove sei?', townHint: 'Puoi cambiarla quando vuoi in alto sullo schermo.', townStay: 'Resto a {town}', townPlaceholder: 'Bologna', townLabel: 'Scrivi una località',
    likesAsk: 'Che cosa ti piace?', likesHint: 'La prima schermata parte da qui.', likesCount: { one: 'Scelti: {count}', other: 'Scelti: {count}' },
    faceAsk: 'Fatti vedere dagli amici', camera: 'Scatta una foto', library: 'Dalla galleria', faceDone: 'Stai benissimo', faceOther: 'Un’altra foto',
    nickAsk: 'Come ti trovano gli amici?', nickLabel: 'Nick', nickSample: 'anna.bo', nickHint: 'Da {min} a {max} lettere, cifre, punti e trattini bassi.', nickFree: '@{nick} è libero', nickTaken: 'Questo nick è già di qualcuno.', nickLooking: 'Controllo…', nickKeep: 'Prendo questo nick',
    venueAsk: 'Come si chiama il tuo locale?', venueLabel: 'Nome del locale', venueSample: 'Mleczna', venueNone: 'Non è ancora su TAPI. Puoi aggiungerlo in pochi minuti.', venueAdd: 'Aggiungi {name}', goGuide: 'Si parte', venueMine: 'È il mio', savedBiz: 'Account pronto. Ancora due parole sul locale.', venueOther: 'Non è questo, ne aggiungo uno nuovo',
    venueTaken: 'Questo locale ha già un proprietario. Se è un errore, scrivici da Aiuto.', photoWait: 'Carico la foto…',
  },
});

export const finish = defineCopy({
  pl: { guest: 'Przeglądasz jako gość. Zaloguj się, gdy zechcesz zbierać kupony.', signIn: 'Zaloguj', bye: 'Powodzenia. Miasto czeka.' },
  en: { guest: 'You are browsing as a guest. Sign in when you want to collect coupons.', signIn: 'Sign in', bye: 'Have fun. The city is waiting.' },
  it: { guest: 'Stai esplorando come ospite. Accedi quando vuoi raccogliere coupon.', signIn: 'Accedi', bye: 'Buon divertimento. La città ti aspetta.' },
});
