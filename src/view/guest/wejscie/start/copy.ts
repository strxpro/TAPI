import { defineCopy } from '../../../i18n/core';

/** The greeting and the four things one tries at once. */
export const play = defineCopy({
  pl: {
    skip: 'Pomiń', next: 'Dalej', back: 'Wróć', scene: '{at} z {of}', account: 'Załóż konto', sample: 'przykład', last: 'Do miasta',
    see: 'Zobacz, co się dziś dzieje', tap: 'Zbliż telefon przy kasie, dostajesz punkty', scratch: 'Zdrap codzienną nagrodę', meet: 'Umów się ze znajomymi',
    doSee: 'Przesuń', doTap: 'Dotknij', doScratch: 'Zdrap',
    places: 'Dziś w Twoim mieście', stand: 'Zbliż telefon do stojaka', hold: 'Zbliż do stojaka', points: 'punktów', firstVisit: 'za pierwszą wizytę', reveal: 'Zdrap nagrodę', tomorrow: 'Jutro następna',
    friend: 'Ania', friend2: 'Kuba', they: 'Ania i Kuba idą', we: 'Idziecie we troje', me: 'Ty', event: 'Koncert w parku', event2: 'Targ ze smakami', event3: 'Kino pod chmurką', when: 'piątek, 20:00', go: 'Idę tam', going: 'Idziesz',
    hi: 'Siemka', hiFirst: 'Lokale, punkty i znajomi w Twoim mieście.', hiBack: 'Miło, że jesteś.', hiPin: 'Pinezka TAPI',
    start: 'Zaczynajmy', have: 'Mam już konto', biz: 'Mam lokal', city: 'Od razu do miasta',
  },
  en: {
    skip: 'Skip', next: 'Next', back: 'Back', scene: '{at} of {of}', account: 'Create an account', sample: 'example', last: 'To the city',
    see: 'See what’s on today', tap: 'Hold your phone at the till and get points', scratch: 'Scratch your daily reward', meet: 'Meet up with friends',
    doSee: 'Swipe', doTap: 'Tap', doScratch: 'Scratch',
    places: 'Today in your town', stand: 'Hold the phone to the stand', hold: 'Hold it to the stand', points: 'points', firstVisit: 'for a first visit', reveal: 'Scratch the reward', tomorrow: 'Another one tomorrow',
    friend: 'Anna', friend2: 'Jack', they: 'Anna and Jack are going', we: 'The three of you are going', me: 'You', event: 'Concert in the park', event2: 'Street food market', event3: 'Open-air cinema', when: 'Friday, 8 pm', go: 'I’m going', going: 'You’re going',
    hi: 'Hiya', hiFirst: 'Venues, points and friends in your town.', hiBack: 'Good to see you.', hiPin: 'The TAPI pin',
    start: 'Let’s go', have: 'I have an account', biz: 'I have a venue', city: 'Straight to the city',
  },
  it: {
    skip: 'Salta', next: 'Avanti', back: 'Indietro', scene: '{at} di {of}', account: 'Crea un account', sample: 'esempio', last: 'In città',
    see: 'Guarda cosa succede oggi', tap: 'Avvicina il telefono alla cassa e prendi punti', scratch: 'Gratta il premio di ogni giorno', meet: 'Mettiti d’accordo con gli amici',
    doSee: 'Scorri', doTap: 'Tocca', doScratch: 'Gratta',
    places: 'Oggi nella tua città', stand: 'Avvicina il telefono all’espositore', hold: 'Avvicinalo all’espositore', points: 'punti', firstVisit: 'per la prima visita', reveal: 'Gratta il premio', tomorrow: 'Domani un altro',
    friend: 'Anna', friend2: 'Luca', they: 'Anna e Luca ci vanno', we: 'Ci andate in tre', me: 'Tu', event: 'Concerto nel parco', event2: 'Mercato dei sapori', event3: 'Cinema all’aperto', when: 'venerdì, 20:00', go: 'Ci vado', going: 'Ci vai',
    hi: 'Ciao', hiFirst: 'Locali, punti e amici nella tua città.', hiBack: 'Che bello rivederti.', hiPin: 'Il segnaposto di TAPI',
    start: 'Si parte', have: 'Ho già un account', biz: 'Ho un locale', city: 'Subito in città',
  },
});

/** The account, one thing on the screen at a time. */
export const steps = defineCopy({
  pl: {
    mailHave: 'Miło, że wracasz', mailNew: 'Załóż konto',
    nameAsk: 'Jak masz na imię?', nameSample: 'Ola', surname: 'Nazwisko', surnameHint: 'Możesz pominąć. Widzisz je tylko Ty.',
    lastAsk: 'Jeszcze zgody', saved: 'Punkty i kupony są już zapisywane.', toCity: 'Do miasta', hello: 'Siemka, {name}! Miło, że jesteś',
  },
  en: {
    mailHave: 'Good to have you back', mailNew: 'Create an account',
    nameAsk: 'What’s your name?', nameSample: 'Kate', surname: 'Surname', surnameHint: 'You can skip it. Only you see it.',
    lastAsk: 'Just the consents', saved: 'Your points and coupons are being kept from now on.', toCity: 'To the city', hello: 'Hiya, {name}! Good to have you here',
  },
  it: {
    mailHave: 'Bello rivederti', mailNew: 'Crea un account',
    nameAsk: 'Come ti chiami?', nameSample: 'Anna', surname: 'Cognome', surnameHint: 'Puoi saltarlo. Lo vedi solo tu.',
    lastAsk: 'Ancora i consensi', saved: 'Da ora punti e coupon restano salvati.', toCity: 'In città', hello: 'Ciao, {name}! Che bello averti qui',
  },
});
