import { defineCopy } from '../../i18n/core';
import { POINTS } from '../../config/business';

export const copy = defineCopy({
  pl: {
    me: 'Ja', points: 'Twoje punkty', inbox: 'Skrzynka', saved: 'Zapisane', coupons: 'Kupony', bookings: 'Rezerwacje', settings: 'Ustawienia',
    unread: { one: '{count} nieprzeczytane', few: '{count} nieprzeczytane', many: '{count} nieprzeczytanych' },
    edit: 'Zmień imię i zdjęcie', people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' },
    waiting: 'czeka na odpowiedź', couponNow: 'Kupon w {venue}',
    myVenue: 'Mój lokal', panel: 'Panel TAPI', haveVenue: 'Masz lokal?', closed: 'Nie masz tu dostępu z tego konta',
    strangerTitle: 'Zbieraj\nmiasto', strangerText: `Konto trzyma punkty, kupony i rezerwacje. Za pierwszą wizytę w lokalu jest ${POINTS.visit + POINTS.firstVisit} pkt.`,
    signIn: 'Zaloguj', startTitle: 'Jeszcze\nchwila', startText: 'Zostały imię i zgody. Potem punkty zaczną się zbierać.', finish: 'Dokończ', account: 'Konto', newTerms: 'Nowy\nregulamin', newTermsText: 'Przeczytaj i zdecyduj. Bez tego punkty i rezerwacje czekają.', read: 'Przeczytaj',
    blocked: 'Konto\nzablokowane', blockedText: 'Możesz pobrać swoje dane, usunąć konto albo się odwołać.',
    goneBy: 'Konto zniknie najpóźniej',
    pointsFailed: 'Punkty się nie wczytały. Dotknij, spróbujemy znowu.', failed: 'Nie wiemy jeszcze, kto trzyma ten telefon. Spróbuj znowu.',

    photo: 'Zdjęcie', camera: 'Aparat', library: 'Galeria', noPhoto: 'Bez zdjęcia', name: 'Imię', nameHint: 'Tak widzi Cię ekipa. Obcy widzą pierwsze słowo.',
    save: 'Zapisz', profile: 'To Ty', ready: 'Gotowe',

    change: 'Zmień', done: 'Gotowe', undo: 'Cofnij', gone: 'Usunięte', remove: 'Usuń {name}', cancelled: 'Odwołane',
    savedFailed: 'Zapisane miejsca się nie wczytały.', savedStranger: 'Zapisuj miejsca po drodze. Poczekają na Twoim koncie.',

    likes: 'Lubię', likesNone: 'Wybierz, a Miasto ustawi się pod Ciebie.', likesSome: { one: 'Miasto układa się pod {count} rzecz', few: 'Miasto układa się pod {count} rzeczy', many: 'Miasto układa się pod {count} rzeczy' },

    worlds: 'Dokąd', city: 'Miasto', here: 'tu jesteś', person: 'Zmień osobę',
  },
  en: {
    me: 'Me', points: 'Your points', inbox: 'Inbox', saved: 'Saved', coupons: 'Coupons', bookings: 'Bookings', settings: 'Settings',
    unread: { one: '{count} unread', other: '{count} unread' },
    edit: 'Change name and photo', people: { one: '{count} person', other: '{count} people' },
    waiting: 'waiting for an answer', couponNow: 'Coupon at {venue}',
    myVenue: 'My venue', panel: 'TAPI panel', haveVenue: 'Got a venue?', closed: 'This account has no access here',
    strangerTitle: 'Collect\nthe city', strangerText: `An account keeps your points, coupons and bookings. A first visit to a venue is worth ${POINTS.visit + POINTS.firstVisit} pts.`,
    signIn: 'Sign in', startTitle: 'Almost\nthere', startText: 'Your name and consents are left. Then points start to add up.', finish: 'Finish', account: 'Account', newTerms: 'New\nterms', newTermsText: 'Read them and decide. Until then points and bookings wait.', read: 'Read',
    blocked: 'Account\nblocked', blockedText: 'You can download your data, delete the account or appeal.',
    goneBy: 'The account goes by',
    pointsFailed: 'Your points did not load. Tap to try again.', failed: 'We do not know yet who is holding this phone. Try again.',

    photo: 'Photo', camera: 'Camera', library: 'Library', noPhoto: 'No photo', name: 'Name', nameHint: 'This is how your crew sees you. Strangers see the first word.',
    save: 'Save', profile: 'That’s you', ready: 'Done',

    change: 'Edit', done: 'Done', undo: 'Undo', gone: 'Removed', remove: 'Remove {name}', cancelled: 'Cancelled',
    savedFailed: 'Your saved places did not load.', savedStranger: 'Save places along the way. They will wait in your account.',

    likes: 'I like', likesNone: 'Choose, and City arranges itself for you.', likesSome: { one: 'City leans towards {count} thing', other: 'City leans towards {count} things' },

    worlds: 'Where to', city: 'City', here: 'you are here', person: 'Change person',
  },
  it: {
    me: 'Profilo', points: 'I tuoi punti', inbox: 'Posta', saved: 'Salvati', coupons: 'Coupon', bookings: 'Prenotazioni', settings: 'Impostazioni',
    unread: { one: '{count} da leggere', other: '{count} da leggere' },
    edit: 'Cambia nome e foto', people: { one: '{count} persona', other: '{count} persone' },
    waiting: 'in attesa di risposta', couponNow: 'Coupon da {venue}',
    myVenue: 'Il mio locale', panel: 'Pannello TAPI', haveVenue: 'Hai un locale?', closed: 'Con questo account non puoi entrare qui',
    strangerTitle: 'Colleziona\nla città', strangerText: `L’account tiene punti, coupon e prenotazioni. La prima visita in un locale vale ${POINTS.visit + POINTS.firstVisit} punti.`,
    signIn: 'Accedi', startTitle: 'Ci siamo\nquasi', startText: 'Mancano il nome e i consensi. Poi i punti iniziano a sommarsi.', finish: 'Completa', account: 'Account', newTerms: 'Nuove\ncondizioni', newTermsText: 'Leggi e decidi. Nel frattempo punti e prenotazioni aspettano.', read: 'Leggi',
    blocked: 'Account\nbloccato', blockedText: 'Puoi scaricare i tuoi dati, eliminare l’account o fare ricorso.',
    goneBy: 'L’account sparisce entro il',
    pointsFailed: 'I punti non si sono caricati. Tocca per riprovare.', failed: 'Non sappiamo ancora chi ha in mano questo telefono. Riprova.',

    photo: 'Foto', camera: 'Fotocamera', library: 'Galleria', noPhoto: 'Senza foto', name: 'Nome', nameHint: 'Così ti vede la squadra. Gli altri vedono la prima parola.',
    save: 'Salva', profile: 'Sei tu', ready: 'Fatto',

    change: 'Modifica', done: 'Fatto', undo: 'Annulla', gone: 'Rimosso', remove: 'Rimuovi {name}', cancelled: 'Annullato',
    savedFailed: 'I posti salvati non si sono caricati.', savedStranger: 'Salva i posti che trovi. Ti aspettano nel tuo account.',

    likes: 'Mi piace', likesNone: 'Scegli, e Città si sistema per te.', likesSome: { one: 'Città dà spazio a {count} cosa', other: 'Città dà spazio a {count} cose' },

    worlds: 'Dove vai', city: 'Città', here: 'sei qui', person: 'Cambia persona',
  },
});
