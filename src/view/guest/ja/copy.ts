import { defineCopy } from '../../i18n/core';
import { POINTS, TRIAL } from '../../config/business';

export const copy = defineCopy({
  pl: {
    me: 'Profil', account: 'Konto', saved: 'Zapisane', rewards: 'Nagrody', settings: 'Ustawienia', help: 'Pomoc',
    yourData: 'Twoje dane', change: 'Edytuj', edit: 'Edytuj imię i zdjęcie', name: 'Imię', email: 'E-mail', since: 'Z nami od', likes: 'Lubię', likesPick: 'Wybierz',
    yours: 'Twoje sprawy', bookings: 'Rezerwacje', inbox: 'Skrzynka', unread: { one: '{count} nieprzeczytane', few: '{count} nieprzeczytane', many: '{count} nieprzeczytanych' },
    people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' }, waiting: 'czeka na odpowiedź', couponNow: 'Kupon w {venue}',
    places2: 'Twoje miejsca', myVenue: 'Twoja firma', myVenueText: 'Rezerwacje, oferty i menu', panel: 'Panel TAPI', panelText: 'Zgłoszenia, lokale i stojaki', haveVenue: 'Prowadzisz lokal?', haveVenueText: `Załóż konto firmowe, ${TRIAL.days} dni próby za 0 zł`, closed: 'Z tego konta tam nie wejdziesz',
    goneBy: 'Konto zniknie najpóźniej {date}', goneText: 'Do tego dnia wszystko działa. Możesz się rozmyślić.', tooLate: 'Usuwanie konta już się zaczęło. Za późno, żeby je zatrzymać.', keep: 'Zostaję',

    strangerTitle: 'Zaloguj się, żeby zbierać punkty', strangerText: 'Kupony, zapisane miejsca, poziomy i nagrody zapisują się tylko na koncie.', perk1: `${POINTS.visit + POINTS.firstVisit} pkt za pierwszą wizytę w lokalu`, perk2: 'Kupony i rezerwacje', perk3: 'Zapisane miejsca i plany dnia',
    signIn: 'Dalej z e-mailem', haveVenueShort: 'Masz lokal?', bizSignIn: 'Zaloguj się jako firma', settingsText: 'Język, motyw i dźwięk',
    startTitle: 'Jeszcze chwila', startText: 'Zostały imię i zgody. Potem punkty zaczną się zbierać.', finish: 'Dokończ', newTerms: 'Mamy nowy regulamin', newTermsText: 'Przeczytaj i zdecyduj. Do tego czasu punkty i rezerwacje czekają.', read: 'Przeczytaj',
    blocked: 'Konto jest zablokowane', blockedText: 'Możesz pobrać swoje dane, usunąć konto albo się odwołać.', write: 'Napisz do nas', failed: 'Nie udało się sprawdzić, czy masz tu konto.',

    collections: 'Kolekcje', coupons: 'Kupony', savedFailed: 'Zapisane miejsca się nie wczytały.', savedTitle: 'Zapisuj po drodze', savedStranger: 'Miejsca i wydarzenia poczekają na Twoim koncie.',
    undo: 'Cofnij', gone: 'Usunięte z zapisanych', places: { one: '{count} miejsce', few: '{count} miejsca', many: '{count} miejsc' },
    newList: 'Nowa kolekcja', listName: 'Nazwa', listExample: 'np. Śniadania w weekend', cancel: 'Anuluj', create: 'Utwórz', listsHere: 'Kolekcje są tylko w tym telefonie.',
    listEmpty: 'Pusto. Dorzuć coś z listy poniżej.', listNothing: 'Pusto. Najpierw zapisz jakieś miejsce, potem dorzucisz je tutaj.', listAdd: 'Dodaj z zapisanych', listPut: 'Dodaj {name}', listTake: 'Wyjmij {name}', listRemove: 'Usuń kolekcję {name}', listGone: 'Usunięto: {name}',
    showAtVenue: 'Pokaż w lokalu', noCoupons: 'Brak aktywnych kuponów', noCouponsText: 'Stuknij w stojak w lokalu albo wymień punkty na nagrodę.', scan: 'Skanuj', usedCoupons: 'Wszystkie kupony', couponsFailed: 'Kupony się nie wczytały.',

    points: 'Twoje punkty', pts: 'pkt', level: 'Poziom', toNext: 'Jeszcze {points} do poziomu {level}.', lastLevel: 'Wyżej już nic nie ma.', forFirst: 'pierwsza wizyta', forNext: 'kolejna wizyta', forWeeks: 'seria tygodni', upTo: 'do +{points}',
    prizes: 'Nagrody do odebrania', nearPrizes: 'Najbliższe nagrody', readyCount: { one: '{count} gotowa', few: '{count} gotowe', many: '{count} gotowych' }, morePrizes: 'Pokaż jeszcze {count}', take: 'Odbierz', see: 'Zobacz', free: 'za 0 pkt', missing: 'brakuje {points}',
    noPrizes: 'Na razie bez nagród', noPrizesText: 'Pojawią się, gdy lokale dodadzą nowe oferty.', prizesFailed: 'Nagrody się nie wczytały', pointsFailed: 'Punkty się nie wczytały', again: 'Spróbujmy jeszcze raz.', history: 'Historia punktów', visited: 'Odwiedzone miejsca',

    photo: 'Zdjęcie', camera: 'Aparat', library: 'Galeria', noPhoto: 'Usuń zdjęcie', nameHint: 'Tak widzą Cię znajomi. Obcy widzą pierwsze słowo.', save: 'Zapisz', ready: 'Gotowe', yourProfile: 'Twój profil',

    likesTitle: 'Co lubisz?', likesNone: 'Wybierz, a Odkrywaj ułoży się pod Ciebie.', likesSome: { one: 'Odkrywaj układa się pod {count} rzecz.', few: 'Odkrywaj układa się pod {count} rzeczy.', many: 'Odkrywaj układa się pod {count} rzeczy.' },

    worlds: 'Dokąd idziemy?', city: 'Miasto', cityText: 'Miejsca, plany i punkty', here: 'Tu jesteś', person: 'Zmień osobę',
  },
  en: {
    me: 'Profile', account: 'Account', saved: 'Saved', rewards: 'Rewards', settings: 'Settings', help: 'Help',
    yourData: 'Your details', change: 'Edit', edit: 'Edit name and photo', name: 'Name', email: 'E-mail', since: 'With us since', likes: 'I like', likesPick: 'Choose',
    yours: 'Your things', bookings: 'Bookings', inbox: 'Inbox', unread: { one: '{count} unread', other: '{count} unread' },
    people: { one: '{count} person', other: '{count} people' }, waiting: 'waiting for an answer', couponNow: 'Coupon at {venue}',
    places2: 'Your places', myVenue: 'Your business', myVenueText: 'Bookings, offers and the menu', panel: 'TAPI panel', panelText: 'Reports, venues and stands', haveVenue: 'Do you run a venue?', haveVenueText: `Set up a business account, ${TRIAL.days} days’ trial for 0 zł`, closed: 'This account has no way in there',
    goneBy: 'The account goes by {date}', goneText: 'Everything works until that day. You can change your mind.', tooLate: 'The account is already being deleted. It is too late to stop it.', keep: 'I’m staying',

    strangerTitle: 'Sign in to collect points', strangerText: 'Coupons, saved places, levels and rewards are kept only in an account.', perk1: `${POINTS.visit + POINTS.firstVisit} pts for a first visit to a venue`, perk2: 'Coupons and bookings', perk3: 'Saved places and day plans',
    signIn: 'Continue with e-mail', haveVenueShort: 'Got a venue?', bizSignIn: 'Sign in as a business', settingsText: 'Language, theme and sound',
    startTitle: 'Almost there', startText: 'Your name and consents are left. Then points start to add up.', finish: 'Finish', newTerms: 'We have new terms', newTermsText: 'Read them and decide. Until then your points and bookings wait.', read: 'Read',
    blocked: 'The account is blocked', blockedText: 'You can download your data, delete the account or appeal.', write: 'Write to us', failed: 'We could not check whether you have an account here.',

    collections: 'Collections', coupons: 'Coupons', savedFailed: 'Your saved places did not load.', savedTitle: 'Save along the way', savedStranger: 'Places and events will wait in your account.',
    undo: 'Undo', gone: 'Removed from saved', places: { one: '{count} place', other: '{count} places' },
    newList: 'New collection', listName: 'Name', listExample: 'e.g. Weekend breakfasts', cancel: 'Cancel', create: 'Create', listsHere: 'Collections live only on this phone.',
    listEmpty: 'Empty. Add something from the list below.', listNothing: 'Empty. Save a place first, then add it here.', listAdd: 'Add from saved', listPut: 'Add {name}', listTake: 'Take out {name}', listRemove: 'Delete the collection {name}', listGone: 'Deleted: {name}',
    showAtVenue: 'Show at the venue', noCoupons: 'No active coupons', noCouponsText: 'Tap the stand in a venue or swap points for a reward.', scan: 'Scan', usedCoupons: 'All coupons', couponsFailed: 'Your coupons did not load.',

    points: 'Your points', pts: 'pts', level: 'Level', toNext: '{points} more to level {level}.', lastLevel: 'There is nothing higher.', forFirst: 'first visit', forNext: 'next visit', forWeeks: 'weeks in a row', upTo: 'up to +{points}',
    prizes: 'Rewards to collect', nearPrizes: 'Nearest rewards', readyCount: { one: '{count} ready', other: '{count} ready' }, morePrizes: 'Show {count} more', take: 'Collect', see: 'See', free: 'for 0 pts', missing: '{points} to go',
    noPrizes: 'No rewards for now', noPrizesText: 'They show up when venues add new offers.', prizesFailed: 'The rewards did not load', pointsFailed: 'Your points did not load', again: 'Let’s try again.', history: 'Points history', visited: 'Visited places',

    photo: 'Photo', camera: 'Camera', library: 'Library', noPhoto: 'Remove photo', nameHint: 'This is how friends see you. Strangers see the first word.', save: 'Save', ready: 'Done', yourProfile: 'Your profile',

    likesTitle: 'What do you like?', likesNone: 'Choose, and Discover arranges itself for you.', likesSome: { one: 'Discover leans towards {count} thing.', other: 'Discover leans towards {count} things.' },

    worlds: 'Where to?', city: 'City', cityText: 'Places, plans and points', here: 'You are here', person: 'Change person',
  },
  it: {
    me: 'Profilo', account: 'Account', saved: 'Salvati', rewards: 'Premi', settings: 'Opzioni', help: 'Aiuto',
    yourData: 'I tuoi dati', change: 'Modifica', edit: 'Modifica nome e foto', name: 'Nome', email: 'E-mail', since: 'Con noi dal', likes: 'Mi piace', likesPick: 'Scegli',
    yours: 'Le tue cose', bookings: 'Prenotazioni', inbox: 'Posta', unread: { one: '{count} da leggere', other: '{count} da leggere' },
    people: { one: '{count} persona', other: '{count} persone' }, waiting: 'in attesa di risposta', couponNow: 'Coupon da {venue}',
    places2: 'I tuoi posti', myVenue: 'La tua attività', myVenueText: 'Prenotazioni, offerte e menù', panel: 'Pannello TAPI', panelText: 'Segnalazioni, locali ed espositori', haveVenue: 'Gestisci un locale?', haveVenueText: `Crea un account aziendale, ${TRIAL.days} giorni di prova a 0 zł`, closed: 'Con questo account non puoi entrare lì',
    goneBy: 'L’account sparisce entro il {date}', goneText: 'Fino a quel giorno funziona tutto. Puoi ripensarci.', tooLate: 'L’eliminazione è già iniziata. È troppo tardi per fermarla.', keep: 'Resto',

    strangerTitle: 'Accedi per raccogliere punti', strangerText: 'Coupon, posti salvati, livelli e premi restano solo nell’account.', perk1: `${POINTS.visit + POINTS.firstVisit} punti per la prima visita in un locale`, perk2: 'Coupon e prenotazioni', perk3: 'Posti salvati e itinerari',
    signIn: 'Continua con l’e-mail', haveVenueShort: 'Hai un locale?', bizSignIn: 'Accedi come attività', settingsText: 'Lingua, tema e suono',
    startTitle: 'Ci siamo quasi', startText: 'Mancano il nome e i consensi. Poi i punti iniziano a sommarsi.', finish: 'Completa', newTerms: 'Ci sono nuove condizioni', newTermsText: 'Leggi e decidi. Nel frattempo punti e prenotazioni aspettano.', read: 'Leggi',
    blocked: 'L’account è bloccato', blockedText: 'Puoi scaricare i tuoi dati, eliminare l’account o fare ricorso.', write: 'Scrivici', failed: 'Non siamo riusciti a vedere se hai un account.',

    collections: 'Raccolte', coupons: 'Coupon', savedFailed: 'I posti salvati non si sono caricati.', savedTitle: 'Salva strada facendo', savedStranger: 'Posti ed eventi ti aspettano nel tuo account.',
    undo: 'Annulla', gone: 'Tolto dai salvati', places: { one: '{count} posto', other: '{count} posti' },
    newList: 'Nuova raccolta', listName: 'Nome', listExample: 'es. Colazioni del weekend', cancel: 'Annulla', create: 'Crea', listsHere: 'Le raccolte sono solo su questo telefono.',
    listEmpty: 'Vuota. Aggiungi qualcosa dall’elenco qui sotto.', listNothing: 'Vuota. Prima salva un posto, poi lo aggiungi qui.', listAdd: 'Aggiungi dai salvati', listPut: 'Aggiungi {name}', listTake: 'Togli {name}', listRemove: 'Elimina la raccolta {name}', listGone: 'Eliminata: {name}',
    showAtVenue: 'Mostra nel locale', noCoupons: 'Nessun coupon attivo', noCouponsText: 'Tocca l’espositore in un locale o scambia i punti con un premio.', scan: 'Scansiona', usedCoupons: 'Tutti i coupon', couponsFailed: 'I coupon non si sono caricati.',

    points: 'I tuoi punti', pts: 'punti', level: 'Livello', toNext: 'Ancora {points} al livello {level}.', lastLevel: 'Più in alto non si va.', forFirst: 'prima visita', forNext: 'visita successiva', forWeeks: 'settimane di fila', upTo: 'fino a +{points}',
    prizes: 'Premi da ritirare', nearPrizes: 'Premi più vicini', readyCount: { one: '{count} pronto', other: '{count} pronti' }, morePrizes: 'Mostra altri {count}', take: 'Ritira', see: 'Vedi', free: 'a 0 punti', missing: 'mancano {points}',
    noPrizes: 'Per ora nessun premio', noPrizesText: 'Arrivano quando i locali aggiungono offerte.', prizesFailed: 'I premi non si sono caricati', pointsFailed: 'I punti non si sono caricati', again: 'Riproviamo.', history: 'Storico punti', visited: 'Posti visitati',

    photo: 'Foto', camera: 'Fotocamera', library: 'Galleria', noPhoto: 'Togli la foto', nameHint: 'Così ti vedono gli amici. Gli altri vedono la prima parola.', save: 'Salva', ready: 'Fatto', yourProfile: 'Il tuo profilo',

    likesTitle: 'Cosa ti piace?', likesNone: 'Scegli, e Scopri si sistema per te.', likesSome: { one: 'Scopri dà spazio a {count} cosa.', other: 'Scopri dà spazio a {count} cose.' },

    worlds: 'Dove andiamo?', city: 'Città', cityText: 'Posti, itinerari e punti', here: 'Sei qui', person: 'Cambia persona',
  },
});
