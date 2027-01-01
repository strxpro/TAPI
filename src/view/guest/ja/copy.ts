import { defineCopy } from '../../i18n/core';
import { HANDLE, POINTS, TRIAL } from '../../config/business';

const FIRST = POINTS.visit + POINTS.firstVisit;

export const copy = defineCopy({
  pl: {
    hey: 'Cześć!', noPlaces: 'Tu jeszcze nie ma ani jednego miejsca.', toBoard: 'Wróć do Profilu', editMe: 'Zmień imię i zdjęcie', rLevel: 'Poziom', rRewards: 'Nagrody', rTables: 'Kupony i stoliki', rAlbum: 'Album', rNews: 'Nowości', rSettings: 'Ustawienia',
    have: { one: '{points} punkt', few: '{points} punkty', many: '{points} punktów' }, pointsWord: { one: 'punkt', few: 'punkty', many: 'punktów' }, toLevel: { one: 'Jeszcze {points} punkt i {level}', few: 'Jeszcze {points} punkty i {level}', many: 'Jeszcze {points} punktów i {level}' }, topLevel: 'To już najwyższy poziom', pointsOffline: 'Nie ma sieci. Punkty pokażą się, gdy wróci.',
    now: 'Teraz', nextOne: 'Pokaż następne: {name}', nowTable: 'Twój stolik', nowTableWaits: 'Stolik czeka na odpowiedź', nowCoupon: 'Twój kupon', nowPostcard: 'Kartka z dnia', nowAsk: 'O Tobie', askLikes: 'Co lubisz?', askLikesWhy: 'Podpowiemy Ci miejsca', askFace: 'Pokaż się znajomym', askFaceWhy: 'Zdjęcie i nick, po którym Cię znajdą', askHeard: 'Skąd o nas wiesz?', askHeardWhy: 'Jedno stuknięcie', nowStart: 'Zacznij tutaj', firstVisit: '{points} punktów za pierwszą wizytę', firstHow: 'Zbliż telefon do stojaka w lokalu',
    nothingYet: 'Na razie pusto', toTake: 'do wzięcia', toEarn: 'do zdobycia', waits: { one: 'czeka', few: 'czekają', many: 'czeka' }, forLater: 'na później', ofPlaces: { one: 'z {count} miejsca', few: 'z {count} miejsc', many: 'z {count} miejsc' }, toFind: 'do odkrycia',
    newsCount: { one: '{count} nowa', few: '{count} nowe', many: '{count} nowych' }, settingsHold: 'Twoje dane, noc, język, miasto, powiadomienia', night: 'Noc', speakAndSet: 'Język i ustawienia', iHaveVenue: 'Mam lokal',
    helloText: 'Z kontem zbierasz punkty w lokalach i wymieniasz je na kupony.', open: 'Załóż konto', already: 'Masz już konto? Wejdziesz tym samym guzikiem.',
    inTown: 'Do zdobycia: {town}', prizesTitle: 'Weź je za punkty', prizesStranger: `Pierwsza wizyta w lokalu to od razu ${FIRST} punktów.`, couponsTitle: 'Kupony i stoliki w jednym miejscu', couponsStranger: 'Rezerwujesz i odbierasz w telefonie, pokazujesz w lokalu.', plansTitle: 'Dzień ułożony za Ciebie',
    tables: 'Stoliki', allTables: 'Wszystkie stoliki', nothingKept: 'Nic teraz nie czeka', nothingKeptText: 'Zarezerwuj stolik albo weź kupon na karcie lokalu. Znajdziesz je tutaj.',

    strangerTitle: 'Punkty zbierasz z kontem', strangerText: 'Za każdą wizytę w lokalu. Potem wymieniasz je na kupony.',
    startTitle: 'Jeszcze chwila', startText: 'Zostało imię i regulamin. Potem punkty zaczną się zbierać.', finish: 'Dokończ', newTerms: 'Mamy nowy regulamin', newTermsText: 'Przeczytaj i zdecyduj. Do tego czasu punkty i rezerwacje czekają.', read: 'Przeczytaj',
    blocked: 'Konto jest zablokowane', blockedText: 'Możesz pobrać swoje dane, usunąć konto albo się odwołać.', write: 'Napisz do nas', yourAccount: 'Konto i dane',
    goneBy: 'Konto zniknie najpóźniej {date}', goneText: 'Do tego dnia wszystko działa. Możesz się rozmyślić.', tooLate: 'Usuwanie konta już się zaczęło. Za późno, żeby je zatrzymać.', keep: 'Zostaję',

    people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' }, waiting: 'czeka na odpowiedź', left: 'jeszcze {time}',
    afford: 'Stać Cię na', youHave: 'masz {points}', soon: 'Jeszcze trochę', free: 'gratis', missing: 'brakuje {points}', morePrizes: 'Pokaż jeszcze {count}',
    noPrizes: 'Na razie bez nagród', prizesThere: 'Nagrody w Krakowie', noPrizesText: '{town}: pojawią się, gdy lokale dodadzą oferty.', otherTown: 'Zmień miejscowość', prizesFailed: 'Nagrody się nie wczytały', pointsFailed: 'Punkty się nie wczytały', again: 'Spróbujmy jeszcze raz.',
    albumKnown: { one: 'Znasz {seen} z {count} miejsca', few: 'Znasz {seen} z {count} miejsc', many: 'Znasz {seen} z {count} miejsc' }, albumNone: { one: '{count} miejsce czeka na odkrycie', few: '{count} miejsca czekają na odkrycie', many: '{count} miejsc czeka na odkrycie' }, albumDone: 'Komplet. Znasz tu każde miejsce.', albumMore: 'Rozłóż cały album', albumAll: 'Wszystkie pieczątki', albumSeen: '{name}, odkryte', albumNew: '{name}, jeszcze nieodkryte',
    quarters: 'Odkryta mapa', quartersOf: { one: '{seen} z {count} kwartału', few: '{seen} z {count} kwartałów', many: '{seen} z {count} kwartałów' },
    ways: 'Jak zdobywasz punkty', forFirst: 'Pierwsza wizyta w lokalu', forNext: 'Każda następna', forWeeks: 'Wizyty tydzień po tygodniu', upTo: 'do +{points}', levelStays: 'Gdy wydasz punkty, poziom zostaje.',
    weeks: { one: '{count} tydzień z rzędu', few: '{count} tygodnie z rzędu', many: '{count} tygodni z rzędu' }, weekSafe: 'Ten tydzień już masz.', weekDue: 'Zajrzyj gdzieś do niedzieli, żeby jej nie stracić.', weekStart: 'Jedna wizyta w tygodniu wystarczy.',
    history: 'Ostatnio', wholeHistory: 'Cała historia i poziomy', noHistory: 'Pierwsza wizyta otworzy tę listę.',

    saved: 'Zapisane', kPlaces: 'Miejsca', kEvents: 'Wydarzenia', kLists: 'Kolekcje', allPlaces: 'Wszystkie zapisane miejsca', kFollows: 'Obserwujesz', kCoupons: 'Kupony', kPlans: 'Plany',
    savedFailed: 'Ta lista się nie wczytała', savedTitle: 'Zapisuj po drodze', savedStranger: 'Miejsca i wydarzenia poczekają na Twoim koncie.',
    undo: 'Cofnij', gone: 'Usunięte', takeOff: 'Usuń z zapisanych: {name}', places: { one: '{count} miejsce', few: '{count} miejsca', many: '{count} miejsc' }, findEvents: 'Zobacz wydarzenia', noEvents: 'Żadnych wydarzeń', noEventsText: 'Zapisz koncert albo targ, a dzień wcześniej damy Ci znać.', called: 'odwołane',
    newList: 'Nowa kolekcja', listName: 'Nazwa', listExample: 'np. Śniadania w weekend', cancel: 'Anuluj', create: 'Utwórz', rename: 'Zmień nazwę', saveName: 'Zapisz', listsMove: 'Kolekcje z tego telefonu jeszcze nie przeszły na konto.', noLists: 'Ułóż miejsca po swojemu', noListsText: 'Śniadania, randki, na deszcz. Nazwij pierwszą kolekcję.',
    listEmpty: 'Pusto. Dorzuć coś z listy poniżej.', listNothing: 'Pusto. Najpierw zapisz jakieś miejsce, potem dorzucisz je tutaj.', listAdd: 'Dodaj z zapisanych', listPut: 'Dodaj {name}', listTake: 'Wyjmij {name}', listRemove: 'Usuń kolekcję {name}', listGone: 'Usunięto: {name}', back: 'Wszystkie kolekcje',
    noFollows: 'Nikogo nie obserwujesz', noFollowsText: 'Na karcie lokalu dotknij „Obserwuj”. Nowe oferty, relacje i wydarzenia pojawią się tutaj.', findPlaces: 'Znajdź miejsca', newOffer: 'Nowa oferta: {title}', newEvent: 'Wydarzenie: {title}', newStory: 'Nowa relacja', quiet: 'Na razie cisza', fresh: 'Nowe', ring: 'Powiadamiaj o nowościach: {name}', inviteCrew: 'Zaproś znajomych', inviteTo: 'Zaproś znajomych do: {name}', unfollow: 'Przestań obserwować: {name}', 
    showAtVenue: 'Pokaż w lokalu', usedCoupons: 'Wszystkie kupony',
    noPlans: 'Bez planu', noPlansText: 'Wybierz klimat i porę, a trasę ułożymy z otwartych miejsc.', planDay: 'Zaplanuj dzień', allPlans: 'Wszystkie plany', stops: { one: '{count} przystanek', few: '{count} przystanki', many: '{count} przystanków' },

    photo: 'Zdjęcie', camera: 'Aparat', library: 'Galeria', noPhoto: 'Usuń zdjęcie', name: 'Imię', nameHint: 'Tak widzą Cię znajomi. Obcy widzą pierwsze słowo.',
    handle: 'Nick', handleHint: 'Kto go zna, może wysłać Ci zaproszenie.', handleFree: 'Wolny', handleTaken: 'Ten nick jest zajęty', handleFormat: `Od ${HANDLE.min} do ${HANDLE.max} znaków: małe litery, cyfry, kropka albo podkreślnik`, handleSoon: `Nick można zmienić raz na ${HANDLE.changeDays} dni.`,
    phone: 'Telefon', phoneHint: 'Nieobowiązkowy. Widzisz go tylko Ty.', phoneBad: 'Sprawdź numer', born: 'Rok urodzenia', bornHint: 'Nieobowiązkowy. Sprawdza tylko, czy masz 16 lat. Nikt go nie widzi.', bornBad: 'Wpisz cztery cyfry, np. 1998', bornYoung: 'TAPI jest od 16 lat',
    changed: 'zmienione', back2: 'Cofnij zmiany', save: 'Zapisz zmiany', saved2: 'Zapisane', likes: 'Co lubisz', likesPick: 'Wybierz, a Odkrywaj ułoży się pod Ciebie', email: 'E-mail', since: 'Z nami od {date}',

    likesTitle: 'Co lubisz?', likesNone: 'Wybierz, a Odkrywaj ułoży się pod Ciebie.', likesSome: { one: 'Odkrywaj układa się pod {count} rzecz.', few: 'Odkrywaj układa się pod {count} rzeczy.', many: 'Odkrywaj układa się pod {count} rzeczy.' },

    worlds: 'Dokąd idziemy?', city: 'Miasto', cityText: 'Miejsca, plany i punkty', here: 'Tu jesteś', person: 'Zmień osobę', closed: 'Z tego konta tam nie wejdziesz',
    myVenue: 'Twoja firma', myVenueText: 'Rezerwacje, oferty i menu', panel: 'Panel TAPI', panelText: 'Zgłoszenia, lokale i stojaki', haveVenue: 'Prowadzisz lokal?', haveVenueText: `Załóż konto firmowe, ${TRIAL.days} dni próby za 0 zł`,
  },
  en: {
    hey: 'Hi there!', noPlaces: 'There is not a single place here yet.', toBoard: 'Back to your profile', editMe: 'Change your name and photo', rLevel: 'Level', rRewards: 'Rewards', rTables: 'Coupons and tables', rAlbum: 'Album', rNews: 'News', rSettings: 'Settings',
    have: { one: '{points} point', other: '{points} points' }, pointsWord: { one: 'point', other: 'points' }, toLevel: { one: '{points} more point to {level}', other: '{points} more points to {level}' }, topLevel: 'This is the very top level', pointsOffline: 'You are offline. Your points will show up when you are back.',
    now: 'Now', nextOne: 'Show the next one: {name}', nowTable: 'Your table', nowTableWaits: 'Your table waits for an answer', nowCoupon: 'Your coupon', nowPostcard: 'Postcard of the day', nowAsk: 'About you', askLikes: 'What do you like?', askLikesWhy: 'We will suggest places', askFace: 'Show yourself to friends', askFaceWhy: 'A photo and a nick they can find', askHeard: 'How did you find us?', askHeardWhy: 'Just one tap', nowStart: 'Start here', firstVisit: '{points} points for your first visit', firstHow: 'Hold the phone to the stand in a venue',
    nothingYet: 'Nothing here yet', toTake: 'yours to take', toEarn: 'to earn', waits: { one: 'waiting', other: 'waiting' }, forLater: 'for later', ofPlaces: { one: 'of {count} place', other: 'of {count} places' }, toFind: 'to discover',
    newsCount: { one: '{count} new', other: '{count} new' }, settingsHold: 'Your details, night, language, town, notifications', night: 'Night', speakAndSet: 'Language and settings', iHaveVenue: 'I have a venue',
    helloText: 'With an account you collect points in venues and swap them for coupons.', open: 'Create an account', already: 'Already have one? The same button lets you in.',
    inTown: 'Up for grabs in {town}', prizesTitle: 'Swap points for them', prizesStranger: `A first visit to a venue is ${FIRST} points straight away.`, couponsTitle: 'Coupons and tables in one place', couponsStranger: 'Book and collect on the phone, show it at the venue.', plansTitle: 'A day planned for you',
    tables: 'Tables', allTables: 'All tables', nothingKept: 'Nothing is waiting now', nothingKeptText: 'Book a table or take a coupon on a venue’s card. You will find them here.',

    strangerTitle: 'Points need an account', strangerText: 'You get them for every visit to a venue and swap them for coupons.',
    startTitle: 'Almost there', startText: 'A few questions are left. Then points start to add up.', finish: 'Finish', newTerms: 'We have new terms', newTermsText: 'Read them and decide. Until then your points and bookings wait.', read: 'Read',
    blocked: 'The account is blocked', blockedText: 'You can download your data, delete the account or appeal.', write: 'Write to us', yourAccount: 'Account and data',
    goneBy: 'The account goes by {date}', goneText: 'Everything works until that day. You can change your mind.', tooLate: 'The account is already being deleted. It is too late to stop it.', keep: 'I’m staying',

    people: { one: '{count} person', other: '{count} people' }, waiting: 'waiting for an answer', left: '{time} left',
    afford: 'You can afford', youHave: 'you have {points}', soon: 'Nearly there', free: 'free', missing: '{points} to go', morePrizes: 'Show {count} more',
    noPrizes: 'No rewards for now', prizesThere: 'Rewards in Kraków', noPrizesText: '{town}: they show up when venues add offers.', otherTown: 'Change town', prizesFailed: 'The rewards did not load', pointsFailed: 'Your points did not load', again: 'Let’s try again.',
    albumKnown: { one: 'You know {seen} of {count} place', other: 'You know {seen} of {count} places' }, albumNone: { one: '{count} place waits to be discovered', other: '{count} places wait to be discovered' }, albumDone: 'Complete. You know every place here.', albumMore: 'Unfold the whole album', albumAll: 'All stamps', albumSeen: '{name}, discovered', albumNew: '{name}, not discovered yet',
    quarters: 'Uncovered map', quartersOf: { one: '{seen} of {count} block', other: '{seen} of {count} blocks' },
    ways: 'How you earn points', forFirst: 'First visit to a venue', forNext: 'Every next one', forWeeks: 'Visits week after week', upTo: 'to +{points}', levelStays: 'Spend your points and the level stays.',
    weeks: { one: '{count} week in a row', other: '{count} weeks in a row' }, weekSafe: 'This week already counts.', weekDue: 'Drop in somewhere by Sunday to keep it.', weekStart: 'One visit a week is enough.',
    history: 'Lately', wholeHistory: 'Full history and levels', noHistory: 'Your first visit opens this list.',

    saved: 'Saved', kPlaces: 'Places', kEvents: 'Events', kLists: 'Collections', allPlaces: 'All saved places', kFollows: 'Following', kCoupons: 'Coupons', kPlans: 'Plans',
    savedFailed: 'This list did not load', savedTitle: 'Save along the way', savedStranger: 'Places and events will wait in your account.',
    undo: 'Undo', gone: 'Removed', takeOff: 'Remove from saved: {name}', places: { one: '{count} place', other: '{count} places' }, findEvents: 'See events', noEvents: 'No events', noEventsText: 'Save a concert or a market and we’ll remind you the day before.', called: 'cancelled',
    newList: 'New collection', listName: 'Name', listExample: 'e.g. Weekend breakfasts', cancel: 'Cancel', create: 'Create', rename: 'Rename', saveName: 'Save', listsMove: 'The collections from this phone have not reached your account yet.', noLists: 'Sort places your way', noListsText: 'Breakfasts, dates, rainy days. Name your first collection.',
    listEmpty: 'Empty. Add something from the list below.', listNothing: 'Empty. Save a place first, then add it here.', listAdd: 'Add from saved', listPut: 'Add {name}', listTake: 'Take out {name}', listRemove: 'Delete the collection {name}', listGone: 'Deleted: {name}', back: 'All collections',
    noFollows: 'You follow nobody', noFollowsText: 'Tap “Follow” on a venue’s card. New offers, stories and events will show up here.', findPlaces: 'Find places', newOffer: 'New offer: {title}', newEvent: 'Event: {title}', newStory: 'A new story', quiet: 'Quiet for now', fresh: 'New', ring: 'Notify me about news: {name}', inviteCrew: 'Invite friends', inviteTo: 'Invite friends to: {name}', unfollow: 'Stop following: {name}', 
    showAtVenue: 'Show at the venue', usedCoupons: 'All coupons',
    noPlans: 'No plan yet', noPlansText: 'Pick a mood and a time, and we’ll build a route from open places.', planDay: 'Plan a day', allPlans: 'All plans', stops: { one: '{count} stop', other: '{count} stops' },

    photo: 'Photo', camera: 'Camera', library: 'Library', noPhoto: 'Remove photo', name: 'Name', nameHint: 'This is how friends see you. Strangers see the first word.',
    handle: 'Nickname', handleHint: 'Anyone who knows it can send you a friend request.', handleFree: 'Available', handleTaken: 'This nickname is taken', handleFormat: `${HANDLE.min} to ${HANDLE.max} characters: small letters, digits, a dot or an underscore`, handleSoon: `You can change your nickname once every ${HANDLE.changeDays} days.`,
    phone: 'Phone', phoneHint: 'Optional. Only you can see it.', phoneBad: 'Check the number', born: 'Year of birth', bornHint: 'Optional. It only checks that you are 16. Nobody sees it.', bornBad: 'Type four digits, e.g. 1998', bornYoung: 'TAPI is for people aged 16 and over',
    changed: 'changed', back2: 'Undo changes', save: 'Save changes', saved2: 'Saved', likes: 'What you like', likesPick: 'Choose, and Discover arranges itself for you', email: 'E-mail', since: 'With us since {date}',

    likesTitle: 'What do you like?', likesNone: 'Choose, and Discover arranges itself for you.', likesSome: { one: 'Discover leans towards {count} thing.', other: 'Discover leans towards {count} things.' },

    worlds: 'Where to?', city: 'City', cityText: 'Places, plans and points', here: 'You are here', person: 'Change person', closed: 'This account has no way in there',
    myVenue: 'Your business', myVenueText: 'Bookings, offers and the menu', panel: 'TAPI panel', panelText: 'Reports, venues and stands', haveVenue: 'Do you run a venue?', haveVenueText: `Set up a business account, ${TRIAL.days} days’ trial for 0 zł`,
  },
  it: {
    hey: 'Ciao!', noPlaces: 'Qui non c’è ancora nessun posto.', toBoard: 'Torna al profilo', editMe: 'Cambia nome e foto', rLevel: 'Livello', rRewards: 'Premi', rTables: 'Coupon e tavoli', rAlbum: 'Album', rNews: 'Novità', rSettings: 'Impostazioni',
    have: { one: '{points} punto', other: '{points} punti' }, pointsWord: { one: 'punto', other: 'punti' }, toLevel: { one: 'Ancora {points} punto e sei {level}', other: 'Ancora {points} punti e sei {level}' }, topLevel: 'Sei già al livello più alto', pointsOffline: 'Sei offline. I punti tornano insieme alla rete.',
    now: 'Adesso', nextOne: 'Mostra il prossimo: {name}', nowTable: 'Il tuo tavolo', nowTableWaits: 'Il tavolo aspetta una risposta', nowCoupon: 'Il tuo coupon', nowPostcard: 'Cartolina del giorno', nowAsk: 'Su di te', askLikes: 'Che cosa ti piace?', askLikesWhy: 'Ti consigliamo i posti', askFace: 'Fatti vedere dagli amici', askFaceWhy: 'Una foto e un nick per trovarti', askHeard: 'Come ci hai trovato?', askHeardWhy: 'Basta un tocco', nowStart: 'Comincia da qui', firstVisit: '{points} punti per la prima visita', firstHow: 'Avvicina il telefono all’espositore nel locale',
    nothingYet: 'Per ora vuoto', toTake: 'da prendere', toEarn: 'da guadagnare', waits: { one: 'ti aspetta', other: 'ti aspettano' }, forLater: 'per dopo', ofPlaces: { one: 'di {count} posto', other: 'di {count} posti' }, toFind: 'da scoprire',
    newsCount: { one: '{count} nuova', other: '{count} nuove' }, settingsHold: 'I tuoi dati, notte, lingua, città, notifiche', night: 'Notte', speakAndSet: 'Lingua e impostazioni', iHaveVenue: 'Ho un locale',
    helloText: 'Con un account raccogli punti nei locali e li scambi con i coupon.', open: 'Crea un account', already: 'Ce l’hai già? Entri con lo stesso pulsante.',
    inTown: 'Da guadagnare: {town}', prizesTitle: 'Prendili con i punti', prizesStranger: `La prima visita in un locale vale subito ${FIRST} punti.`, couponsTitle: 'Coupon e tavoli in un solo posto', couponsStranger: 'Prenoti e prendi sul telefono, mostri nel locale.', plansTitle: 'La giornata già pronta',
    tables: 'Tavoli', allTables: 'Tutti i tavoli', nothingKept: 'Adesso non c’è niente in attesa', nothingKeptText: 'Prenota un tavolo o prendi un coupon dalla scheda di un locale. Li trovi qui.',

    strangerTitle: 'I punti si raccolgono con un account', strangerText: 'Ne ricevi a ogni visita in un locale e li scambi con i coupon.',
    startTitle: 'Ci siamo quasi', startText: 'Mancano poche domande. Poi i punti iniziano a sommarsi.', finish: 'Completa', newTerms: 'Ci sono nuove condizioni', newTermsText: 'Leggi e decidi. Nel frattempo punti e prenotazioni aspettano.', read: 'Leggi',
    blocked: 'L’account è bloccato', blockedText: 'Puoi scaricare i tuoi dati, eliminare l’account o fare ricorso.', write: 'Scrivici', yourAccount: 'Account e dati',
    goneBy: 'L’account sparisce entro il {date}', goneText: 'Fino a quel giorno funziona tutto. Puoi ripensarci.', tooLate: 'L’eliminazione è già iniziata. È troppo tardi per fermarla.', keep: 'Resto',

    people: { one: '{count} persona', other: '{count} persone' }, waiting: 'in attesa di risposta', left: 'ancora {time}',
    afford: 'Puoi permetterti', youHave: 'hai {points}', soon: 'Ci sei quasi', free: 'gratis', missing: 'mancano {points}', morePrizes: 'Altri premi: {count}',
    noPrizes: 'Per ora nessun premio', prizesThere: 'Premi a Cracovia', noPrizesText: '{town}: arrivano quando i locali aggiungono offerte.', otherTown: 'Cambia località', prizesFailed: 'I premi non si sono caricati', pointsFailed: 'I punti non si sono caricati', again: 'Riproviamo.',
    albumKnown: { one: 'Conosci {seen} posto su {count}', other: 'Conosci {seen} posti su {count}' }, albumNone: { one: '{count} posto da scoprire', other: '{count} posti da scoprire' }, albumDone: 'Completo. Qui conosci ogni posto.', albumMore: 'Apri tutto l’album', albumAll: 'Tutti i timbri', albumSeen: '{name}, scoperto', albumNew: '{name}, ancora da scoprire',
    quarters: 'Mappa scoperta', quartersOf: { one: '{seen} isolato su {count}', other: '{seen} isolati su {count}' },
    ways: 'Come guadagni punti', forFirst: 'Prima visita in un locale', forNext: 'Ogni visita dopo', forWeeks: 'Visite settimana dopo settimana', upTo: 'fino a +{points}', levelStays: 'Spendi i punti e il livello resta.',
    weeks: { one: '{count} settimana di fila', other: '{count} settimane di fila' }, weekSafe: 'Questa settimana conta già.', weekDue: 'Passa da qualche parte entro domenica per non perderla.', weekStart: 'Basta una visita a settimana.',
    history: 'Di recente', wholeHistory: 'Tutto lo storico e i livelli', noHistory: 'La prima visita apre questo elenco.',

    saved: 'Salvati', kPlaces: 'Posti', kEvents: 'Eventi', kLists: 'Raccolte', allPlaces: 'Tutti i posti salvati', kFollows: 'Segui', kCoupons: 'Coupon', kPlans: 'Itinerari',
    savedFailed: 'Questo elenco non si è caricato', savedTitle: 'Salva strada facendo', savedStranger: 'Posti ed eventi ti aspettano nel tuo account.',
    undo: 'Annulla', gone: 'Tolto', takeOff: 'Togli dai salvati: {name}', places: { one: '{count} posto', other: '{count} posti' }, findEvents: 'Guarda gli eventi', noEvents: 'Nessun evento', noEventsText: 'Salva un concerto o un mercato: te lo ricordiamo il giorno prima.', called: 'annullato',
    newList: 'Nuova raccolta', listName: 'Nome', listExample: 'es. Colazioni del weekend', cancel: 'Annulla', create: 'Crea', rename: 'Rinomina', saveName: 'Salva', listsMove: 'Le raccolte di questo telefono non sono ancora arrivate nell’account.', noLists: 'Ordina i posti a modo tuo', noListsText: 'Colazioni, appuntamenti, giorni di pioggia. Dai un nome alla prima raccolta.',
    listEmpty: 'Vuota. Aggiungi qualcosa dall’elenco qui sotto.', listNothing: 'Vuota. Prima salva un posto, poi lo aggiungi qui.', listAdd: 'Aggiungi dai salvati', listPut: 'Aggiungi {name}', listTake: 'Togli {name}', listRemove: 'Elimina la raccolta {name}', listGone: 'Eliminata: {name}', back: 'Tutte le raccolte',
    noFollows: 'Non segui nessuno', noFollowsText: 'Tocca “Segui” sulla scheda di un locale. Offerte, storie ed eventi nuovi arrivano qui.', findPlaces: 'Trova posti', newOffer: 'Nuova offerta: {title}', newEvent: 'Evento: {title}', newStory: 'Una nuova storia', quiet: 'Per ora tutto tace', fresh: 'Nuovo', ring: 'Avvisami delle novità: {name}', inviteCrew: 'Invita il gruppo', inviteTo: 'Invita il gruppo da: {name}', unfollow: 'Smetti di seguire: {name}', 
    showAtVenue: 'Mostra nel locale', usedCoupons: 'Tutti i coupon',
    noPlans: 'Nessun itinerario', noPlansText: 'Scegli atmosfera e orario: il percorso lo facciamo con i posti aperti.', planDay: 'Pianifica la giornata', allPlans: 'Tutti gli itinerari', stops: { one: '{count} tappa', other: '{count} tappe' },

    photo: 'Foto', camera: 'Fotocamera', library: 'Galleria', noPhoto: 'Togli la foto', name: 'Nome', nameHint: 'Così ti vedono gli amici. Gli altri vedono la prima parola.',
    handle: 'Nickname', handleHint: 'Chi lo conosce può mandarti una richiesta di amicizia.', handleFree: 'Libero', handleTaken: 'Questo nickname è occupato', handleFormat: `Da ${HANDLE.min} a ${HANDLE.max} caratteri: lettere minuscole, cifre, punto o trattino basso`, handleSoon: `Il nickname si può cambiare una volta ogni ${HANDLE.changeDays} giorni.`,
    phone: 'Telefono', phoneHint: 'Facoltativo. Lo vedi solo tu.', phoneBad: 'Controlla il numero', born: 'Anno di nascita', bornHint: 'Facoltativo. Serve solo a controllare che tu abbia 16 anni. Non lo vede nessuno.', bornBad: 'Scrivi quattro cifre, es. 1998', bornYoung: 'TAPI è dai 16 anni in su',
    changed: 'modificato', back2: 'Annulla modifiche', save: 'Salva modifiche', saved2: 'Salvato', likes: 'Cosa ti piace', likesPick: 'Scegli, e Scopri si sistema per te', email: 'E-mail', since: 'Con noi dal {date}',

    likesTitle: 'Cosa ti piace?', likesNone: 'Scegli, e Scopri si sistema per te.', likesSome: { one: 'Scopri dà spazio a {count} cosa.', other: 'Scopri dà spazio a {count} cose.' },

    worlds: 'Dove andiamo?', city: 'Città', cityText: 'Posti, itinerari e punti', here: 'Sei qui', person: 'Cambia persona', closed: 'Con questo account non puoi entrare lì',
    myVenue: 'La tua attività', myVenueText: 'Prenotazioni, offerte e menù', panel: 'Pannello TAPI', panelText: 'Segnalazioni, locali ed espositori', haveVenue: 'Gestisci un locale?', haveVenueText: `Crea un account aziendale, ${TRIAL.days} giorni di prova a 0 zł`,
  },
});
