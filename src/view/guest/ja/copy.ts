import { defineCopy } from '../../i18n/core';
import { HANDLE, POINTS, TRIAL } from '../../config/business';

const FIRST = POINTS.visit + POINTS.firstVisit;

export const copy = defineCopy({
  pl: {
    hey: 'Cześć!', noPlaces: 'Tu jeszcze nie ma ani jednego miejsca.', toBoard: 'Wróć na planszę', editMe: 'Zmień imię i zdjęcie', rLevel: 'Poziom', rRewards: 'Nagrody', rAlbum: 'Album', rNews: 'Nowości', rSettings: 'Ustawienia',
    toLevel: '{points} do poziomu {level}', topLevel: 'Wyżej już nic nie ma', weekWord: { one: 'tydzień z rzędu', few: 'tygodnie z rzędu', many: 'tygodni z rzędu' }, fromStart: 'na start', levelDone: 'masz to', levelFrom: 'od {points}',
    nowYours: 'do wzięcia teraz', inTown: 'Czeka: {town}', savedHint: 'na później', tableWord: 'Stolik', couponsHint: 'z punktów i stuknięć', unreadWord: 'do przeczytania', quietWord: 'wszystko wiesz', newsHint: 'damy Ci znać',
    prizesTitle: 'Weź je za punkty', prizesStranger: `Pierwsza wizyta w lokalu to od razu ${FIRST} punktów.`, couponsTitle: 'Kupony trzymaj tutaj', couponsStranger: 'Odbierasz w telefonie, pokazujesz przy kasie.', plansTitle: 'Dzień ułożony za Ciebie', tables: 'Stoliki',
    sNight: 'Noc', sLanguage: 'Język', sTown: 'Miejscowość', sBell: 'Dzwonek', sFirm: 'Firma', sMore: 'Więcej', on: 'włączony', off: 'wyłączony', bellOn: 'Damy Ci znać', bellOff: 'Bez zgody telefonu nie zadzwonimy', bellBlocked: 'Telefon to blokuje. Dotknij dzwonka, a otworzymy jego ustawienia',

    strangerTitle: 'Zaloguj się, żeby zbierać punkty', strangerText: 'Kupony, zapisane miejsca, poziomy i nagrody zapisują się tylko na koncie.', perk1: `${FIRST} pkt za pierwszą wizytę w lokalu`, perk2: 'Kupony i rezerwacje', perk3: 'Zapisane miejsca i plany dnia',
    signIn: 'Zaloguj się', haveVenueShort: 'Masz lokal?', bizSignIn: 'Zaloguj się jako firma',
    startTitle: 'Jeszcze chwila', startText: 'Zostało kilka pytań. Potem punkty zaczną się zbierać.', finish: 'Dokończ', newTerms: 'Mamy nowy regulamin', newTermsText: 'Przeczytaj i zdecyduj. Do tego czasu punkty i rezerwacje czekają.', read: 'Przeczytaj',
    blocked: 'Konto jest zablokowane', blockedText: 'Możesz pobrać swoje dane, usunąć konto albo się odwołać.', write: 'Napisz do nas', yourAccount: 'Konto i dane',
    goneBy: 'Konto zniknie najpóźniej {date}', goneText: 'Do tego dnia wszystko działa. Możesz się rozmyślić.', tooLate: 'Usuwanie konta już się zaczęło. Za późno, żeby je zatrzymać.', keep: 'Zostaję',

    people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' }, waiting: 'czeka na odpowiedź', left: 'jeszcze {time}',
    afford: 'Stać Cię na', soon: 'Jeszcze trochę', free: 'gratis', missing: 'brakuje {points}', morePrizes: 'Pokaż jeszcze {count}',
    noPrizes: 'Na razie bez nagród', prizesThere: 'Nagrody w Krakowie', noPrizesText: '{town}: pojawią się, gdy lokale dodadzą oferty.', otherTown: 'Zmień miejscowość', prizesFailed: 'Nagrody się nie wczytały', pointsFailed: 'Punkty się nie wczytały', again: 'Spróbujmy jeszcze raz.',
    album: 'Album miejsc', albumOf: '{seen} z {all}', albumLeft: { one: 'Zostało {count} miejsce do odkrycia', few: 'Zostały {count} miejsca do odkrycia', many: 'Zostało {count} miejsc do odkrycia' }, albumDone: 'Komplet. Znasz tu każde miejsce.', albumMore: 'Rozłóż cały album', albumAll: 'Wszystkie pieczątki', albumSeen: '{name}, odkryte', albumNew: '{name}, jeszcze nieodkryte',
    quarters: 'Odkryta mapa', quartersOf: { one: '{seen} z {count} kwartału', few: '{seen} z {count} kwartałów', many: '{seen} z {count} kwartałów' },
    ways: 'Jak zdobywasz', forFirst: 'pierwsza wizyta', forNext: 'każda następna', forWeeks: 'seria tygodni', upTo: 'do {points}',
    weeks: { one: '{count} tydzień z rzędu', few: '{count} tygodnie z rzędu', many: '{count} tygodni z rzędu' }, noStreak: 'Zacznij serię', weekSafe: 'Ten tydzień już masz.', weekDue: 'Zajrzyj gdzieś do niedzieli, żeby jej nie stracić.', weekStart: 'Jedna wizyta w tygodniu wystarczy.',
    history: 'Historia', wholeHistory: 'Cała historia i poziomy', noHistory: 'Pierwsza wizyta otworzy tę listę.', rVisit: 'Wizyta', rFirst: 'Pierwsza wizyta', rStreak: 'Seria tygodni', rClaim: 'Kupon', rRefund: 'Zwrot za kupon', rAdjust: 'Zmiana od TAPI',
    invite: 'Zaproś znajomego', inviteText: 'We dwoje odkrywa się szybciej',

    saved: 'Zapisane', kPlaces: 'Miejsca', kEvents: 'Wydarzenia', kLists: 'Kolekcje', kFollows: 'Obserwujesz', kCoupons: 'Kupony', kPlans: 'Plany',
    savedFailed: 'Ta lista się nie wczytała', savedTitle: 'Zapisuj po drodze', savedStranger: 'Miejsca i wydarzenia poczekają na Twoim koncie.',
    undo: 'Cofnij', gone: 'Usunięte', takeOff: 'Usuń z zapisanych: {name}', places: { one: '{count} miejsce', few: '{count} miejsca', many: '{count} miejsc' }, findEvents: 'Zobacz wydarzenia', noEvents: 'Żadnych wydarzeń', noEventsText: 'Zapisz koncert albo targ, a dzień wcześniej damy Ci znać.', called: 'odwołane',
    newList: 'Nowa kolekcja', listName: 'Nazwa', listExample: 'np. Śniadania w weekend', cancel: 'Anuluj', create: 'Utwórz', rename: 'Zmień nazwę', saveName: 'Zapisz', listsMove: 'Kolekcje z tego telefonu jeszcze nie przeszły na konto.', noLists: 'Ułóż miejsca po swojemu', noListsText: 'Śniadania, randki, na deszcz. Nazwij pierwszą kolekcję.',
    listEmpty: 'Pusto. Dorzuć coś z listy poniżej.', listNothing: 'Pusto. Najpierw zapisz jakieś miejsce, potem dorzucisz je tutaj.', listAdd: 'Dodaj z zapisanych', listPut: 'Dodaj {name}', listTake: 'Wyjmij {name}', listRemove: 'Usuń kolekcję {name}', listGone: 'Usunięto: {name}', back: 'Wszystkie kolekcje',
    noFollows: 'Nikogo nie obserwujesz', noFollowsText: 'Na karcie lokalu dotknij „Obserwuj”. Nowe oferty, relacje i wydarzenia pojawią się tutaj.', findPlaces: 'Znajdź miejsca', newOffer: 'Nowa oferta: {title}', newEvent: 'Wydarzenie: {title}', newStory: 'Nowa relacja', quiet: 'Na razie cisza', fresh: 'Nowe', ring: 'Powiadamiaj o nowościach: {name}', inviteCrew: 'Zaproś ekipę', inviteTo: 'Zaproś ekipę do: {name}', unfollow: 'Przestań obserwować: {name}', 
    showAtVenue: 'Pokaż w lokalu', noCoupons: 'Brak aktywnych kuponów', noCouponsText: 'Stuknij w stojak w lokalu albo wymień punkty na nagrodę.', scan: 'Skanuj', usedCoupons: 'Wszystkie kupony',
    noPlans: 'Bez planu', noPlansText: 'Wybierz klimat i porę, a trasę ułożymy z otwartych miejsc.', planDay: 'Zaplanuj dzień', allPlans: 'Wszystkie plany', stops: { one: '{count} przystanek', few: '{count} przystanki', many: '{count} przystanków' },

    yourProfile: 'Twoje dane', photo: 'Zdjęcie', camera: 'Aparat', library: 'Galeria', noPhoto: 'Usuń zdjęcie', name: 'Imię', nameHint: 'Tak widzą Cię znajomi. Obcy widzą pierwsze słowo.',
    handle: 'Nick', handleHint: 'Kto go zna, może wysłać Ci zaproszenie.', handleFree: 'Wolny', handleTaken: 'Ten nick jest zajęty', handleFormat: `Od ${HANDLE.min} do ${HANDLE.max} znaków: małe litery, cyfry, kropka albo podkreślnik`, handleSoon: `Nick można zmienić raz na ${HANDLE.changeDays} dni.`,
    phone: 'Telefon', phoneHint: 'Nieobowiązkowy. Widzisz go tylko Ty.', phoneBad: 'Sprawdź numer', born: 'Rok urodzenia', bornHint: 'Nieobowiązkowy. Sprawdza tylko, czy masz 16 lat. Nikt go nie widzi.', bornBad: 'Wpisz cztery cyfry, np. 1998', bornYoung: 'TAPI jest od 16 lat',
    changed: 'zmienione', back2: 'Cofnij zmiany', save: 'Zapisz zmiany', saved2: 'Zapisane', likes: 'Co lubisz', likesPick: 'Wybierz, a Odkrywaj ułoży się pod Ciebie', email: 'E-mail', since: 'Z nami od {date}',

    likesTitle: 'Co lubisz?', likesNone: 'Wybierz, a Odkrywaj ułoży się pod Ciebie.', likesSome: { one: 'Odkrywaj układa się pod {count} rzecz.', few: 'Odkrywaj układa się pod {count} rzeczy.', many: 'Odkrywaj układa się pod {count} rzeczy.' },

    worlds: 'Dokąd idziemy?', city: 'Miasto', cityText: 'Miejsca, plany i punkty', here: 'Tu jesteś', person: 'Zmień osobę', closed: 'Z tego konta tam nie wejdziesz',
    myVenue: 'Twoja firma', myVenueText: 'Rezerwacje, oferty i menu', panel: 'Panel TAPI', panelText: 'Zgłoszenia, lokale i stojaki', haveVenue: 'Prowadzisz lokal?', haveVenueText: `Załóż konto firmowe, ${TRIAL.days} dni próby za 0 zł`,
  },
  en: {
    hey: 'Hi there!', noPlaces: 'There is not a single place here yet.', toBoard: 'Back to the board', editMe: 'Change your name and photo', rLevel: 'Level', rRewards: 'Rewards', rAlbum: 'Album', rNews: 'News', rSettings: 'Settings',
    toLevel: '{points} until {level}', topLevel: 'This is the very top', weekWord: { one: 'week in a row', other: 'weeks in a row' }, fromStart: 'to start with', levelDone: 'done', levelFrom: 'from {points}',
    nowYours: 'yours right now', inTown: 'Waiting: {town}', savedHint: 'for later', tableWord: 'Table', couponsHint: 'from points and taps', unreadWord: 'to read', quietWord: 'all caught up', newsHint: 'we’ll let you know',
    prizesTitle: 'Swap points for them', prizesStranger: `A first visit to a venue is ${FIRST} points straight away.`, couponsTitle: 'Keep your coupons here', couponsStranger: 'Get them on the phone, show them at the till.', plansTitle: 'A day planned for you', tables: 'Tables',
    sNight: 'Night', sLanguage: 'Language', sTown: 'Town', sBell: 'Bell', sFirm: 'Business', sMore: 'More', on: 'on', off: 'off', bellOn: 'We’ll let you know', bellOff: 'Without the phone’s permission we cannot ring', bellBlocked: 'The phone blocks it. Tap the bell and we’ll open its settings',

    strangerTitle: 'Sign in to collect points', strangerText: 'Coupons, saved places, levels and rewards are kept only in an account.', perk1: `${FIRST} pts for a first visit to a venue`, perk2: 'Coupons and bookings', perk3: 'Saved places and day plans',
    signIn: 'Sign in', haveVenueShort: 'Got a venue?', bizSignIn: 'Sign in as a business',
    startTitle: 'Almost there', startText: 'A few questions are left. Then points start to add up.', finish: 'Finish', newTerms: 'We have new terms', newTermsText: 'Read them and decide. Until then your points and bookings wait.', read: 'Read',
    blocked: 'The account is blocked', blockedText: 'You can download your data, delete the account or appeal.', write: 'Write to us', yourAccount: 'Account and data',
    goneBy: 'The account goes by {date}', goneText: 'Everything works until that day. You can change your mind.', tooLate: 'The account is already being deleted. It is too late to stop it.', keep: 'I’m staying',

    people: { one: '{count} person', other: '{count} people' }, waiting: 'waiting for an answer', left: '{time} left',
    afford: 'You can afford', soon: 'Nearly there', free: 'free', missing: '{points} to go', morePrizes: 'Show {count} more',
    noPrizes: 'No rewards for now', prizesThere: 'Rewards in Kraków', noPrizesText: '{town}: they show up when venues add offers.', otherTown: 'Change town', prizesFailed: 'The rewards did not load', pointsFailed: 'Your points did not load', again: 'Let’s try again.',
    album: 'Album of places', albumOf: '{seen} of {all}', albumLeft: { one: '{count} place left to discover', other: '{count} places left to discover' }, albumDone: 'Complete. You know every place here.', albumMore: 'Unfold the whole album', albumAll: 'All stamps', albumSeen: '{name}, discovered', albumNew: '{name}, not discovered yet',
    quarters: 'Uncovered map', quartersOf: { one: '{seen} of {count} block', other: '{seen} of {count} blocks' },
    ways: 'How you earn', forFirst: 'first visit', forNext: 'every next one', forWeeks: 'weeks in a row', upTo: 'up to {points}',
    weeks: { one: '{count} week in a row', other: '{count} weeks in a row' }, noStreak: 'Start a streak', weekSafe: 'This week already counts.', weekDue: 'Drop in somewhere by Sunday to keep it.', weekStart: 'One visit a week is enough.',
    history: 'History', wholeHistory: 'Full history and levels', noHistory: 'Your first visit opens this list.', rVisit: 'Visit', rFirst: 'First visit', rStreak: 'Weeks in a row', rClaim: 'Coupon', rRefund: 'Coupon refund', rAdjust: 'Change by TAPI',
    invite: 'Invite a friend', inviteText: 'Two discover faster than one',

    saved: 'Saved', kPlaces: 'Places', kEvents: 'Events', kLists: 'Collections', kFollows: 'Following', kCoupons: 'Coupons', kPlans: 'Plans',
    savedFailed: 'This list did not load', savedTitle: 'Save along the way', savedStranger: 'Places and events will wait in your account.',
    undo: 'Undo', gone: 'Removed', takeOff: 'Remove from saved: {name}', places: { one: '{count} place', other: '{count} places' }, findEvents: 'See events', noEvents: 'No events', noEventsText: 'Save a concert or a market and we’ll remind you the day before.', called: 'cancelled',
    newList: 'New collection', listName: 'Name', listExample: 'e.g. Weekend breakfasts', cancel: 'Cancel', create: 'Create', rename: 'Rename', saveName: 'Save', listsMove: 'The collections from this phone have not reached your account yet.', noLists: 'Sort places your way', noListsText: 'Breakfasts, dates, rainy days. Name your first collection.',
    listEmpty: 'Empty. Add something from the list below.', listNothing: 'Empty. Save a place first, then add it here.', listAdd: 'Add from saved', listPut: 'Add {name}', listTake: 'Take out {name}', listRemove: 'Delete the collection {name}', listGone: 'Deleted: {name}', back: 'All collections',
    noFollows: 'You follow nobody', noFollowsText: 'Tap “Follow” on a venue’s card. New offers, stories and events will show up here.', findPlaces: 'Find places', newOffer: 'New offer: {title}', newEvent: 'Event: {title}', newStory: 'A new story', quiet: 'Quiet for now', fresh: 'New', ring: 'Notify me about news: {name}', inviteCrew: 'Invite the crew', inviteTo: 'Invite the crew to: {name}', unfollow: 'Stop following: {name}', 
    showAtVenue: 'Show at the venue', noCoupons: 'No active coupons', noCouponsText: 'Tap the stand in a venue or swap points for a reward.', scan: 'Scan', usedCoupons: 'All coupons',
    noPlans: 'No plan yet', noPlansText: 'Pick a mood and a time, and we’ll build a route from open places.', planDay: 'Plan a day', allPlans: 'All plans', stops: { one: '{count} stop', other: '{count} stops' },

    yourProfile: 'Your details', photo: 'Photo', camera: 'Camera', library: 'Library', noPhoto: 'Remove photo', name: 'Name', nameHint: 'This is how friends see you. Strangers see the first word.',
    handle: 'Nickname', handleHint: 'Anyone who knows it can send you a friend request.', handleFree: 'Available', handleTaken: 'This nickname is taken', handleFormat: `${HANDLE.min} to ${HANDLE.max} characters: small letters, digits, a dot or an underscore`, handleSoon: `You can change your nickname once every ${HANDLE.changeDays} days.`,
    phone: 'Phone', phoneHint: 'Optional. Only you can see it.', phoneBad: 'Check the number', born: 'Year of birth', bornHint: 'Optional. It only checks that you are 16. Nobody sees it.', bornBad: 'Type four digits, e.g. 1998', bornYoung: 'TAPI is for people aged 16 and over',
    changed: 'changed', back2: 'Undo changes', save: 'Save changes', saved2: 'Saved', likes: 'What you like', likesPick: 'Choose, and Discover arranges itself for you', email: 'E-mail', since: 'With us since {date}',

    likesTitle: 'What do you like?', likesNone: 'Choose, and Discover arranges itself for you.', likesSome: { one: 'Discover leans towards {count} thing.', other: 'Discover leans towards {count} things.' },

    worlds: 'Where to?', city: 'City', cityText: 'Places, plans and points', here: 'You are here', person: 'Change person', closed: 'This account has no way in there',
    myVenue: 'Your business', myVenueText: 'Bookings, offers and the menu', panel: 'TAPI panel', panelText: 'Reports, venues and stands', haveVenue: 'Do you run a venue?', haveVenueText: `Set up a business account, ${TRIAL.days} days’ trial for 0 zł`,
  },
  it: {
    hey: 'Ciao!', noPlaces: 'Qui non c’è ancora nessun posto.', toBoard: 'Torna alla bacheca', editMe: 'Cambia nome e foto', rLevel: 'Livello', rRewards: 'Premi', rAlbum: 'Album', rNews: 'Novità', rSettings: 'Impostazioni',
    toLevel: '{points} al livello {level}', topLevel: 'Più in alto non si va', weekWord: { one: 'settimana di fila', other: 'settimane di fila' }, fromStart: 'si parte da qui', levelDone: 'fatto', levelFrom: 'da {points}',
    nowYours: 'subito per te', inTown: 'Ti aspettano: {town}', savedHint: 'per dopo', tableWord: 'Tavolo', couponsHint: 'con punti e tocchi', unreadWord: 'da leggere', quietWord: 'tutto letto', newsHint: 'ti avvisiamo noi',
    prizesTitle: 'Prendili con i punti', prizesStranger: `La prima visita in un locale vale subito ${FIRST} punti.`, couponsTitle: 'I coupon stanno qui', couponsStranger: 'Li prendi sul telefono, li mostri alla cassa.', plansTitle: 'La giornata già pronta', tables: 'Tavoli',
    sNight: 'Notte', sLanguage: 'Lingua', sTown: 'Località', sBell: 'Avvisi', sFirm: 'Azienda', sMore: 'Altro', on: 'attivi', off: 'disattivati', bellOn: 'Ti avvisiamo noi', bellOff: 'Senza il permesso del telefono non possiamo avvisarti', bellBlocked: 'Il telefono li blocca. Tocca gli avvisi e apriamo le sue impostazioni',

    strangerTitle: 'Accedi per raccogliere punti', strangerText: 'Coupon, posti salvati, livelli e premi restano solo nell’account.', perk1: `${FIRST} punti per la prima visita in un locale`, perk2: 'Coupon e prenotazioni', perk3: 'Posti salvati e itinerari',
    signIn: 'Accedi', haveVenueShort: 'Hai un locale?', bizSignIn: 'Accedi come attività',
    startTitle: 'Ci siamo quasi', startText: 'Mancano poche domande. Poi i punti iniziano a sommarsi.', finish: 'Completa', newTerms: 'Ci sono nuove condizioni', newTermsText: 'Leggi e decidi. Nel frattempo punti e prenotazioni aspettano.', read: 'Leggi',
    blocked: 'L’account è bloccato', blockedText: 'Puoi scaricare i tuoi dati, eliminare l’account o fare ricorso.', write: 'Scrivici', yourAccount: 'Account e dati',
    goneBy: 'L’account sparisce entro il {date}', goneText: 'Fino a quel giorno funziona tutto. Puoi ripensarci.', tooLate: 'L’eliminazione è già iniziata. È troppo tardi per fermarla.', keep: 'Resto',

    people: { one: '{count} persona', other: '{count} persone' }, waiting: 'in attesa di risposta', left: 'ancora {time}',
    afford: 'Puoi permetterti', soon: 'Ci sei quasi', free: 'gratis', missing: 'mancano {points}', morePrizes: 'Altri premi: {count}',
    noPrizes: 'Per ora nessun premio', prizesThere: 'Premi a Cracovia', noPrizesText: '{town}: arrivano quando i locali aggiungono offerte.', otherTown: 'Cambia località', prizesFailed: 'I premi non si sono caricati', pointsFailed: 'I punti non si sono caricati', again: 'Riproviamo.',
    album: 'Album dei posti', albumOf: '{seen} su {all}', albumLeft: { one: 'Resta {count} posto da scoprire', other: 'Restano {count} posti da scoprire' }, albumDone: 'Completo. Qui conosci ogni posto.', albumMore: 'Apri tutto l’album', albumAll: 'Tutti i timbri', albumSeen: '{name}, scoperto', albumNew: '{name}, ancora da scoprire',
    quarters: 'Mappa scoperta', quartersOf: { one: '{seen} isolato su {count}', other: '{seen} isolati su {count}' },
    ways: 'Come guadagni punti', forFirst: 'prima visita', forNext: 'ogni visita dopo', forWeeks: 'settimane di fila', upTo: 'fino a {points}',
    weeks: { one: '{count} settimana di fila', other: '{count} settimane di fila' }, noStreak: 'Inizia una serie', weekSafe: 'Questa settimana conta già.', weekDue: 'Passa da qualche parte entro domenica per non perderla.', weekStart: 'Basta una visita a settimana.',
    history: 'Storico', wholeHistory: 'Tutto lo storico e i livelli', noHistory: 'La prima visita apre questo elenco.', rVisit: 'Visita', rFirst: 'Prima visita', rStreak: 'Settimane di fila', rClaim: 'Coupon', rRefund: 'Rimborso coupon', rAdjust: 'Modifica di TAPI',
    invite: 'Invita un amico', inviteText: 'In due si scopre più in fretta',

    saved: 'Salvati', kPlaces: 'Posti', kEvents: 'Eventi', kLists: 'Raccolte', kFollows: 'Segui', kCoupons: 'Coupon', kPlans: 'Itinerari',
    savedFailed: 'Questo elenco non si è caricato', savedTitle: 'Salva strada facendo', savedStranger: 'Posti ed eventi ti aspettano nel tuo account.',
    undo: 'Annulla', gone: 'Tolto', takeOff: 'Togli dai salvati: {name}', places: { one: '{count} posto', other: '{count} posti' }, findEvents: 'Guarda gli eventi', noEvents: 'Nessun evento', noEventsText: 'Salva un concerto o un mercato: te lo ricordiamo il giorno prima.', called: 'annullato',
    newList: 'Nuova raccolta', listName: 'Nome', listExample: 'es. Colazioni del weekend', cancel: 'Annulla', create: 'Crea', rename: 'Rinomina', saveName: 'Salva', listsMove: 'Le raccolte di questo telefono non sono ancora arrivate nell’account.', noLists: 'Ordina i posti a modo tuo', noListsText: 'Colazioni, appuntamenti, giorni di pioggia. Dai un nome alla prima raccolta.',
    listEmpty: 'Vuota. Aggiungi qualcosa dall’elenco qui sotto.', listNothing: 'Vuota. Prima salva un posto, poi lo aggiungi qui.', listAdd: 'Aggiungi dai salvati', listPut: 'Aggiungi {name}', listTake: 'Togli {name}', listRemove: 'Elimina la raccolta {name}', listGone: 'Eliminata: {name}', back: 'Tutte le raccolte',
    noFollows: 'Non segui nessuno', noFollowsText: 'Tocca “Segui” sulla scheda di un locale. Offerte, storie ed eventi nuovi arrivano qui.', findPlaces: 'Trova posti', newOffer: 'Nuova offerta: {title}', newEvent: 'Evento: {title}', newStory: 'Una nuova storia', quiet: 'Per ora tutto tace', fresh: 'Nuovo', ring: 'Avvisami delle novità: {name}', inviteCrew: 'Invita il gruppo', inviteTo: 'Invita il gruppo da: {name}', unfollow: 'Smetti di seguire: {name}', 
    showAtVenue: 'Mostra nel locale', noCoupons: 'Nessun coupon attivo', noCouponsText: 'Tocca l’espositore in un locale o scambia i punti con un premio.', scan: 'Scansiona', usedCoupons: 'Tutti i coupon',
    noPlans: 'Nessun itinerario', noPlansText: 'Scegli atmosfera e orario: il percorso lo facciamo con i posti aperti.', planDay: 'Pianifica la giornata', allPlans: 'Tutti gli itinerari', stops: { one: '{count} tappa', other: '{count} tappe' },

    yourProfile: 'I tuoi dati', photo: 'Foto', camera: 'Fotocamera', library: 'Galleria', noPhoto: 'Togli la foto', name: 'Nome', nameHint: 'Così ti vedono gli amici. Gli altri vedono la prima parola.',
    handle: 'Nickname', handleHint: 'Chi lo conosce può mandarti una richiesta di amicizia.', handleFree: 'Libero', handleTaken: 'Questo nickname è occupato', handleFormat: `Da ${HANDLE.min} a ${HANDLE.max} caratteri: lettere minuscole, cifre, punto o trattino basso`, handleSoon: `Il nickname si può cambiare una volta ogni ${HANDLE.changeDays} giorni.`,
    phone: 'Telefono', phoneHint: 'Facoltativo. Lo vedi solo tu.', phoneBad: 'Controlla il numero', born: 'Anno di nascita', bornHint: 'Facoltativo. Serve solo a controllare che tu abbia 16 anni. Non lo vede nessuno.', bornBad: 'Scrivi quattro cifre, es. 1998', bornYoung: 'TAPI è dai 16 anni in su',
    changed: 'modificato', back2: 'Annulla modifiche', save: 'Salva modifiche', saved2: 'Salvato', likes: 'Cosa ti piace', likesPick: 'Scegli, e Scopri si sistema per te', email: 'E-mail', since: 'Con noi dal {date}',

    likesTitle: 'Cosa ti piace?', likesNone: 'Scegli, e Scopri si sistema per te.', likesSome: { one: 'Scopri dà spazio a {count} cosa.', other: 'Scopri dà spazio a {count} cose.' },

    worlds: 'Dove andiamo?', city: 'Città', cityText: 'Posti, itinerari e punti', here: 'Sei qui', person: 'Cambia persona', closed: 'Con questo account non puoi entrare lì',
    myVenue: 'La tua attività', myVenueText: 'Prenotazioni, offerte e menù', panel: 'Pannello TAPI', panelText: 'Segnalazioni, locali ed espositori', haveVenue: 'Gestisci un locale?', haveVenueText: `Crea un account aziendale, ${TRIAL.days} giorni di prova a 0 zł`,
  },
});
