import { defineCopy } from '../../i18n/core';
import { BOOKING, COUPON, LIMITS, POINTS, TAP } from '../../config/business';

/** Numbers of the business, so that an answer in „Pomoc” never says something else than the app does. */
const N = {
  visit: POINTS.visit, first: POINTS.visit + POINTS.firstVisit, again: TAP.againAfterHours,
  coupon: COUPON.minutes, answer: BOOKING.answerHours, days: LIMITS.deletionDays, exports: LIMITS.exportsPerDay,
};

export const copy = defineCopy({
  pl: {
    settings: 'Ustawienia', look: 'Wygląd', light: 'Jasny', dark: 'Ciemny', phone: 'Telefon',
    feel: 'Dotyk', notify: 'Powiadomienia', likes: 'Lubię', privacy: 'Prywatność', help: 'Pomoc', account: 'Konto',
    signIn: 'Zaloguj', finish: 'Dokończ', language: 'Język', on: 'Włączone', off: 'Wyłączone',

    f1: 'Muśnięcie', f2: 'Klik', f3: 'Klocek', f4: 'Stempel', f5: 'Bum',
    haptics: 'Wibracje', sounds: 'Dźwięk', noHaptics: 'To urządzenie nie wibruje. Dźwięk zadziała.',
    playground: 'Dotknij i poczuj', silent: 'Cicho. Włącz wibracje albo dźwięk.',

    friendsSee: 'Wizyty', friendsSeeOn: 'Ekipa widzi, gdzie masz stemple.', friendsSeeOff: 'Nikt nie widzi, gdzie masz stemple.',
    friendsSeeLabel: 'Ekipa widzi moje wizyty',
    ranking: 'Ranking', rankingOn: 'Ekipa widzi Twoje punkty w rankingu.', rankingOff: 'Nie ma Cię w rankingu ekipy.',
    rankingLabel: 'Jestem w rankingu ekipy',
    blocked: 'Zablokowane osoby', blockedNone: 'Nikogo nie blokujesz.', blockedFailed: 'Nie udało się wczytać listy blokad.',
    unblocked: '{name} może Cię znowu zaprosić',
    myData: 'Moje dane', myDataText: 'Wszystko, co TAPI o Tobie wie, w jednym pliku.', getFile: 'Pobierz',
    fileReady: 'Plik gotowy', fileSaved: '{name}, {size} kB', fileAgain: 'Jeszcze raz',
    fileFailed: 'Pliku nie udało się zapisać. Spróbuj jeszcze raz.',
    policy: 'Polityka',

    signOut: 'Wyloguj', signOutAsk: 'Wylogować?', stay: 'Zostań',
    deleteAccount: 'Usuń konto', deleteTitle: 'Co zniknie',
    deleteList: 'Punkty, stemple i kupony. Rezerwacje: odwołamy je w lokalach. Opinie, wiadomości, zdjęcia i ekipa. Zapisane miejsca i plany.',
    deleteStays: 'Lokale zachowają samą liczbę wizyt, bez Twojego imienia. Tego nie da się cofnąć.',
    deleteVenue: `Masz lokal. Jeśli nikt inny za niego nie odpowiada, najpierw go zamkniemy: potrwa to do ${N.days} dni i do tego czasu możesz się rozmyślić.`,
    deleteHold: 'Przytrzymaj', deleteLabel: 'Usuń konto na zawsze', keepAccount: 'Zostaw',
    goneBy: 'Konto zniknie najpóźniej', keepIt: 'Zostaję', tooLate: 'Usuwanie konta już się zaczęło. Za późno, żeby je zatrzymać.', deletionText: 'Do tego dnia wszystko działa. Możesz się rozmyślić.',
    accountText: 'Tym adresem się logujesz.',

    q1: 'Punkty', q2: 'Kupon', q3: 'Stolik', q4: 'Stojak', q5: 'Kod',
    a1: `Stuknij telefonem w stojak w lokalu. Pierwsza wizyta w nowym miejscu to ${N.first} pkt, każda następna ${N.visit}. W tym samym lokalu znowu po ${N.again} godzinach.`,
    a2: `Weź go dopiero przy barze, działa ${N.coupon} minut. Pokaż kod obsłudze. Jeśli wygaśnie nieużyty, punkty wrócą.`,
    a3: `Lokal odpowiada najpóźniej w ${N.answer} godziny. Odpowiedź przyjdzie do skrzynki. Rezerwację odwołasz w każdej chwili.`,
    a4: 'Zbliż górę telefonu i poczekaj sekundę. Nic? Zeskanuj kod QR aparatem albo wpisz 8 znaków spod kodu.',
    a5: 'Kod przychodzi e-mailem w minutę. Zajrzyj do spamu i sprawdź literówkę w adresie. Nowy kod wyślesz z tego samego ekranu.',
    questions: 'Częste pytania',
    write: 'Napisz', call: 'Zadzwoń', noContact: 'Adresu i telefonu do TAPI jeszcze tu nie ma. Pojawią się przed startem.',
    noContactTitle: 'Kontakt',
    noMail: 'Nie ma tu programu pocztowego. Adres skopiowany: {address}', copyFailed: 'Napisz na {address}',
    terms: 'Regulamin', forVenues: 'Dla lokali', version: 'Wersja {version}', demo: 'pokaz z przykładowymi danymi',

    legalShort: 'Najważniejsze', draft: 'To wersja robocza. Czeka na dane firmy i prawnika.', polishOnly: 'Ten dokument istnieje tylko po polsku.',
    copyDoc: 'Kopiuj', shareDoc: 'Wyślij', notCopied: 'Nie udało się skopiować. Wyślij dokument jako plik.', notSent: 'Nie udało się. Skopiuj tekst.',
  },
  en: {
    settings: 'Settings', look: 'Look', light: 'Light', dark: 'Dark', phone: 'Phone',
    feel: 'Touch', notify: 'Notifications', likes: 'I like', privacy: 'Privacy', help: 'Help', account: 'Account',
    signIn: 'Sign in', finish: 'Finish', language: 'Language', on: 'On', off: 'Off',

    f1: 'Brush', f2: 'Click', f3: 'Block', f4: 'Stamp', f5: 'Boom',
    haptics: 'Vibration', sounds: 'Sound', noHaptics: 'This device does not vibrate. Sound will work.',
    playground: 'Touch and feel', silent: 'Quiet. Turn on vibration or sound.',

    friendsSee: 'Visits', friendsSeeOn: 'Your crew can see where you have stamps.', friendsSeeOff: 'Nobody can see where you have stamps.',
    friendsSeeLabel: 'My crew can see my visits',
    ranking: 'Ranking', rankingOn: 'Your crew sees your points in the ranking.', rankingOff: 'You are not in the crew ranking.',
    rankingLabel: 'I am in the crew ranking',
    blocked: 'Blocked people', blockedNone: 'You are not blocking anyone.', blockedFailed: 'The list of blocked people did not load.',
    unblocked: '{name} can invite you again',
    myData: 'My data', myDataText: 'Everything TAPI knows about you, in one file.', getFile: 'Download',
    fileReady: 'File ready', fileSaved: '{name}, {size} kB', fileAgain: 'Once more',
    fileFailed: 'The file could not be saved. Try again.',
    policy: 'Policy',

    signOut: 'Sign out', signOutAsk: 'Sign out?', stay: 'Stay',
    deleteAccount: 'Delete account', deleteTitle: 'What goes',
    deleteList: 'Points, stamps and coupons. Bookings: we cancel them with the venues. Reviews, messages, photos and your crew. Saved places and plans.',
    deleteStays: 'Venues keep only the number of visits, without your name. This cannot be undone.',
    deleteVenue: `You run a venue. If nobody else is responsible for it, we close it first: that takes up to ${N.days} days, and until then you can change your mind.`,
    deleteHold: 'Hold', deleteLabel: 'Delete the account for good', keepAccount: 'Keep it',
    goneBy: 'The account goes by', keepIt: 'I’m staying', tooLate: 'The account is already being deleted. It is too late to stop it.', deletionText: 'Everything works until that day. You can change your mind.',
    accountText: 'This is the address you sign in with.',

    q1: 'Points', q2: 'Coupon', q3: 'Table', q4: 'Stand', q5: 'Code',
    a1: `Tap your phone on the stand in a venue. A first visit somewhere new is ${N.first} pts, every next one ${N.visit}. The same venue counts again after ${N.again} hours.`,
    a2: `Get it when you are at the bar, it lasts ${N.coupon} minutes. Show the code to the staff. If it runs out unused, the points come back.`,
    a3: `The venue answers within ${N.answer} hours. The answer lands in your inbox. You can cancel a booking at any time.`,
    a4: 'Hold the top of the phone close and wait a second. Nothing? Scan the QR code with the camera or type the 8 characters below it.',
    a5: 'The code arrives by e-mail within a minute. Look in spam and check the address for a typo. You can send a new one from the same screen.',
    questions: 'Common questions',
    write: 'Write', call: 'Call', noContact: 'There is no address or phone number for TAPI here yet. They will appear before launch.',
    noContactTitle: 'Contact',
    noMail: 'No mail app here. Address copied: {address}', copyFailed: 'Write to {address}',
    terms: 'Terms', forVenues: 'For venues', version: 'Version {version}', demo: 'demo with sample data',

    legalShort: 'In short', draft: 'This is a draft. It is waiting for the company details and a lawyer.', polishOnly: 'This document exists in Polish only.',
    copyDoc: 'Copy', shareDoc: 'Share', notCopied: 'That did not copy. Share it as a file.', notSent: 'That did not work. Copy the text instead.',
  },
  it: {
    settings: 'Impostazioni', look: 'Aspetto', light: 'Chiaro', dark: 'Scuro', phone: 'Telefono',
    feel: 'Tatto', notify: 'Notifiche', likes: 'Mi piace', privacy: 'Privacy', help: 'Aiuto', account: 'Account',
    signIn: 'Accedi', finish: 'Completa', language: 'Lingua', on: 'Attivo', off: 'Spento',

    f1: 'Sfioro', f2: 'Clic', f3: 'Blocco', f4: 'Timbro', f5: 'Bum',
    haptics: 'Vibrazione', sounds: 'Suono', noHaptics: 'Questo dispositivo non vibra. Il suono funziona.',
    playground: 'Tocca e senti', silent: 'Silenzio. Attiva la vibrazione o il suono.',

    friendsSee: 'Visite', friendsSeeOn: 'La squadra vede dove hai i timbri.', friendsSeeOff: 'Nessuno vede dove hai i timbri.',
    friendsSeeLabel: 'La squadra vede le mie visite',
    ranking: 'Classifica', rankingOn: 'La squadra vede i tuoi punti in classifica.', rankingOff: 'Non sei nella classifica della squadra.',
    rankingLabel: 'Sono nella classifica della squadra',
    blocked: 'Persone bloccate', blockedNone: 'Non blocchi nessuno.', blockedFailed: 'L’elenco delle persone bloccate non si è caricato.',
    unblocked: '{name} può invitarti di nuovo',
    myData: 'I miei dati', myDataText: 'Tutto quello che TAPI sa di te, in un solo file.', getFile: 'Scarica',
    fileReady: 'File pronto', fileSaved: '{name}, {size} kB', fileAgain: 'Di nuovo',
    fileFailed: 'Il file non si è salvato. Riprova.',
    policy: 'Informativa',

    signOut: 'Esci', signOutAsk: 'Vuoi uscire?', stay: 'Resta',
    deleteAccount: 'Elimina account', deleteTitle: 'Cosa sparisce',
    deleteList: 'Punti, timbri e coupon. Prenotazioni: le disdiciamo nei locali. Recensioni, messaggi, foto e la squadra. Posti salvati e itinerari.',
    deleteStays: 'Ai locali resta solo il numero di visite, senza il tuo nome. Non si può annullare.',
    deleteVenue: `Hai un locale. Se nessun altro ne è responsabile, prima lo chiudiamo: servono fino a ${N.days} giorni e nel frattempo puoi ripensarci.`,
    deleteHold: 'Tieni premuto', deleteLabel: 'Elimina l’account per sempre', keepAccount: 'Tienilo',
    goneBy: 'L’account sparisce entro il', keepIt: 'Resto', tooLate: 'L’eliminazione è già iniziata. È troppo tardi per fermarla.', deletionText: 'Fino a quel giorno funziona tutto. Puoi ripensarci.',
    accountText: 'Accedi con questo indirizzo.',

    q1: 'Punti', q2: 'Coupon', q3: 'Tavolo', q4: 'Espositore', q5: 'Codice',
    a1: `Avvicina il telefono all’espositore del locale. La prima visita in un posto nuovo vale ${N.first} punti, le altre ${N.visit}. Lo stesso locale vale di nuovo dopo ${N.again} ore.`,
    a2: `Prendilo quando sei al banco, dura ${N.coupon} minuti. Mostra il codice al personale. Se scade senza essere usato, i punti tornano.`,
    a3: `Il locale risponde entro ${N.answer} ore. La risposta arriva nella posta dell’app. Puoi disdire quando vuoi.`,
    a4: 'Avvicina la parte alta del telefono e aspetta un secondo. Niente? Inquadra il codice QR o scrivi gli 8 caratteri sotto il codice.',
    a5: 'Il codice arriva via e-mail in un minuto. Guarda nello spam e controlla l’indirizzo. Puoi inviarne uno nuovo dalla stessa schermata.',
    questions: 'Domande frequenti',
    write: 'Scrivi', call: 'Chiama', noContact: 'L’indirizzo e il telefono di TAPI non ci sono ancora. Arriveranno prima del lancio.',
    noContactTitle: 'Contatti',
    noMail: 'Qui non c’è un’app di posta. Indirizzo copiato: {address}', copyFailed: 'Scrivi a {address}',
    terms: 'Condizioni', forVenues: 'Per i locali', version: 'Versione {version}', demo: 'demo con dati di esempio',

    legalShort: 'In breve', draft: 'È una bozza. Mancano i dati dell’azienda e il parere di un avvocato.', polishOnly: 'Questo documento esiste solo in polacco.',
    copyDoc: 'Copia', shareDoc: 'Invia', notCopied: 'Non è stato copiato. Invialo come file.', notSent: 'Non è andata. Copia il testo.',
  },
});

/** Each language says its own name. */
export const LANGUAGE_NAMES = { pl: 'Polski', en: 'English', it: 'Italiano' } as const;
