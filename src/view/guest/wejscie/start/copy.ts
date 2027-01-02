import { defineCopy } from '../../../i18n/core';

/** The steps one plays with. */
export const play = defineCopy({
  pl: {
    tapScan: 'Zeskanuj kod przy kasie',
    skip: 'Pomiń', next: 'Dalej', back: 'Wróć', scene: '{at} z {of}', account: 'Załóż konto', sample: 'przykład', last: 'Do miasta',
    seekSay: 'Znajdź miejsce\nna dziś', seekDo: 'Następne miejsce',
    tapSay: 'Zbieraj punkty\nprzy kasie', tapDo: 'Zbliż telefon do znaczka TAPI przy kasie', points: 'punktów za pierwszą wizytę',
    voteSay: 'Wybierzcie razem,\ngdzie dziś', voteDo: 'Twój głos', left: 'Głos na kawę', right: 'Głos na tort', votes: '{n} z {of}',
    hi: 'Siemka', hiFirst: 'Lokale, punkty i znajomi w Twoim mieście.', hiBack: 'Miło, że jesteś.', hiPin: 'Pinezka TAPI',
    start: 'Zaczynajmy', have: 'Mam już konto', biz: 'Mam lokal', city: 'Od razu do miasta',
  },
  en: {
    tapScan: 'Scan the code at the counter',
    skip: 'Skip', next: 'Next', back: 'Back', scene: '{at} of {of}', account: 'Create an account', sample: 'example', last: 'To the city',
    seekSay: 'Find your place\nfor today', seekDo: 'Next place',
    tapSay: 'Collect points\nat the till', tapDo: 'Hold your phone to the TAPI sign at the counter', points: 'points for a first visit',
    voteSay: 'Pick the place\nwith friends', voteDo: 'Your vote', left: 'Vote for coffee', right: 'Vote for cake', votes: '{n} of {of}',
    hi: 'Hiya', hiFirst: 'Venues, points and friends in your town.', hiBack: 'Good to see you.', hiPin: 'The TAPI pin',
    start: 'Let’s go', have: 'I have an account', biz: 'I have a venue', city: 'Straight to the city',
  },
  it: {
    tapScan: 'Inquadra il codice alla cassa',
    skip: 'Salta', next: 'Avanti', back: 'Indietro', scene: '{at} di {of}', account: 'Crea un account', sample: 'esempio', last: 'In città',
    seekSay: 'Trova il posto\ngiusto per oggi', seekDo: 'Il prossimo posto',
    tapSay: 'Raccogli punti\nalla cassa', tapDo: 'Avvicina il telefono al segno TAPI alla cassa', points: 'punti per la prima visita',
    voteSay: 'Scegliete insieme\ndove andare', voteDo: 'Il tuo voto', left: 'Voto per il caffè', right: 'Voto per la torta', votes: '{n} su {of}',
    hi: 'Ciao', hiFirst: 'Locali, punti e amici nella tua città.', hiBack: 'Che bello rivederti.', hiPin: 'Il segnaposto di TAPI',
    start: 'Si parte', have: 'Ho già un account', biz: 'Ho un locale', city: 'Subito in città',
  },
});

/** The account, one thing on the screen at a time. */
export const steps = defineCopy({
  pl: {
    mailHave: 'Miło, że wracasz', mailNew: 'Załóż konto',
    nameAsk: 'Jak masz na imię?', nameSample: 'Ola',
    hello: 'Cześć, {name}!', saved: 'Punkty i kupony są już zapisywane.', toCity: 'Do miasta',
  },
  en: {
    mailHave: 'Good to have you back', mailNew: 'Create an account',
    nameAsk: 'What’s your name?', nameSample: 'Kate',
    hello: 'Hi, {name}!', saved: 'Your points and coupons are being kept from now on.', toCity: 'To the city',
  },
  it: {
    mailHave: 'Bello rivederti', mailNew: 'Crea un account',
    nameAsk: 'Come ti chiami?', nameSample: 'Anna',
    hello: 'Ciao, {name}!', saved: 'Da ora punti e coupon restano salvati.', toCity: 'Alla città',
  },
});
