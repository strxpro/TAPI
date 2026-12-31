import { defineCopy } from '../../../i18n/core';

/** The four scenes one plays with, and the four doors after them. */
export const play = defineCopy({
  pl: {
    skip: 'Pomiń', next: 'Dalej', back: 'Wróć', scene: 'Scena {at} z {of}', sample: 'przykład',
    tapSay: 'Przyłóż telefon do stojaka, a punkty wpadną same', tapDo: 'Przyłóż telefon do stojaka', points: 'punktów za pierwszą wizytę',
    iceSay: 'Idź przez miasto, a mapa pęknie jak lód', iceDo: 'Rozbij lód',
    sumSay: 'Ustaw kwotę, a plan dnia ułoży się sam', sumDo: 'Kwota na dzień',
    voteSay: 'Zaproś znajomych i wybierzcie miejsce razem', voteDo: 'Twój głos', left: 'Głos na burgera', right: 'Głos na tort', votes: '{n} z {of}',
    doors: 'Wejdź do TAPI', first: 'Jestem tu pierwszy raz', have: 'Mam konto', biz: 'Prowadzę lokal', look: 'Tylko się rozejrzę',
  },
  en: {
    skip: 'Skip', next: 'Next', back: 'Back', scene: 'Scene {at} of {of}', sample: 'example',
    tapSay: 'Hold your phone to the stand and the points drop in', tapDo: 'Hold the phone to the stand', points: 'points for a first visit',
    iceSay: 'Walk the city and its map cracks open like ice', iceDo: 'Break the ice',
    sumSay: 'Set a budget and your day plans itself', sumDo: 'Budget for the day',
    voteSay: 'Bring your friends and pick the place together', voteDo: 'Your vote', left: 'Vote for the burger', right: 'Vote for the cake', votes: '{n} of {of}',
    doors: 'Come in to TAPI', first: 'I’m new here', have: 'I have an account', biz: 'I run a venue', look: 'Just looking around',
  },
  it: {
    skip: 'Salta', next: 'Avanti', back: 'Indietro', scene: 'Scena {at} di {of}', sample: 'esempio',
    tapSay: 'Avvicina il telefono all’espositore e i punti arrivano da soli', tapDo: 'Avvicina il telefono all’espositore', points: 'punti per la prima visita',
    iceSay: 'Cammina per la città e la mappa si rompe come ghiaccio', iceDo: 'Rompi il ghiaccio',
    sumSay: 'Scegli una cifra e la giornata si organizza da sola', sumDo: 'Cifra per la giornata',
    voteSay: 'Invita gli amici e scegliete il posto insieme', voteDo: 'Il tuo voto', left: 'Voto per il burger', right: 'Voto per la torta', votes: '{n} su {of}',
    doors: 'Entra in TAPI', first: 'Sono qui per la prima volta', have: 'Ho un account', biz: 'Gestisco un locale', look: 'Do solo un’occhiata',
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
    venueAsk: 'Jak nazywa się Twój lokal?', venueLabel: 'Nazwa lokalu', venueSample: 'Mleczna', venueNone: 'Nie ma go jeszcze w TAPI. Dodasz go w kilka minut.', venueAdd: 'Dodaj {name}', venueMine: 'To mój lokal: {name}', venueOther: 'To nie ten, dodaję nowy',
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
    venueAsk: 'What is your venue called?', venueLabel: 'Name of the venue', venueSample: 'Mleczna', venueNone: 'It is not on TAPI yet. You can add it in a few minutes.', venueAdd: 'Add {name}', venueMine: 'This one is mine: {name}', venueOther: 'Not this one, add a new venue',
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
    venueAsk: 'Come si chiama il tuo locale?', venueLabel: 'Nome del locale', venueSample: 'Mleczna', venueNone: 'Non è ancora su TAPI. Puoi aggiungerlo in pochi minuti.', venueAdd: 'Aggiungi {name}', venueMine: 'È il mio: {name}', venueOther: 'Non è questo, ne aggiungo uno nuovo',
    venueTaken: 'Questo locale ha già un proprietario. Se è un errore, scrivici da Aiuto.', photoWait: 'Carico la foto…',
  },
});

export const finish = defineCopy({
  pl: { guest: 'Przeglądasz jako gość. Zaloguj się, gdy zechcesz zbierać kupony.', signIn: 'Zaloguj' },
  en: { guest: 'You are browsing as a guest. Sign in when you want to collect coupons.', signIn: 'Sign in' },
  it: { guest: 'Stai esplorando come ospite. Accedi quando vuoi raccogliere coupon.', signIn: 'Accedi' },
});
