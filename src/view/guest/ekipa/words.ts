/** Words of „Znajomi”: people, conversations, groups, a friend's page. The invitations and the evening keep theirs in `copy.ts`. */
import { defineCopy } from '../../i18n/core';

export const words = defineCopy({
  pl: {
    title: 'Znajomi', people: 'Ludzie', talks: 'Rozmowy', groups: 'Grupy', capsules: 'Kapsuły czasu', waiting: { one: '{count} nowa rzecz', few: '{count} nowe rzeczy', many: '{count} nowych rzeczy' },
    makeAccount: 'Załóż konto', haveCode: 'Mam kod', doorText: 'Zobacz, kto z Twoich jest teraz na mieście, i dołącz.', aloneText: 'Dodaj kogoś, a zobaczysz, kiedy jest na mieście.', addFirst: 'Dodaj pierwszą osobę',

    find: 'Znajdź znajomego', findHint: 'Imię albo nick', clear: 'Wyczyść', add: 'Dodaj', friendsAll: 'Znajomi', showEveryone: 'Pokaż wszystkich ({count})', privacy: 'Kto co o Tobie widzi',
    onMap: 'Na mapie', till: 'do\u00a0{time}', today: 'Dziś: {venue}', writeTo: 'Napisz do: {name}',
    goThere: 'Idę tam', theyWillKnow: '{name} dowie się, że będziesz o {time}', showWay: 'Pokaż drogę', leftAlready: 'Już tam nikogo nie ma',
    youAre: 'Jesteś w: {venue}', youAreMap: 'Jesteś na mapie', endHere: 'Już mnie nie ma', asksIn: '{name} chce Cię dodać', wantsIn: 'Chce Cię dodać', accept: 'Dodaj', refuse: 'Nie teraz, {name}',
    nobodyHere: 'Nie ma nikogo o nazwie „{word}”', inviteThem: 'Zaproś', lookFor: 'Szukaj {handle} w TAPI', noNick: 'Nikt nie ma nicku {handle}', noNickText: 'Sprawdź litery albo wyślij link.',
    asked: 'Zapytano', open: 'Otwórz', itsYou: 'To Ty',

    startNew: 'Dodaj osobę albo zacznij rozmowę', startTitle: 'Z kim?', startText: 'Jedna osoba to rozmowa, kilka to grupa.', startFirst: 'Zacznij rozmowę', addPerson: 'Dodaj osobę', foundOf: { one: 'Załóż grupę: {count} osoba i Ty', few: 'Załóż grupę: {count} osoby i Ty', many: 'Załóż grupę: {count} osób i Ty' }, evening: 'Wieczór', eveningText: 'Kiedy i dokąd, z głosowaniem', capsuleText: 'Otworzycie ją za jakiś czas',
    voteNow: 'Zagłosuj, dokąd idziecie', leadsNow: 'Na razie prowadzi {venue}', noPlaceYet: 'Jeszcze bez miejsca', addPhoto: 'Dodaj zdjęcie albo awatar', addPhotoText: 'Znajomi widzą na razie tylko literę', noCapsules: 'Schowajcie coś na później', groupsAround: 'Grupy w okolicy',

    newCrew: 'Nowa grupa', findTalk: 'Znajdź rozmowę', noTalksText: 'Napisz do kogoś albo zaproś znajomych na wieczór.', quiet: 'Jeszcze nikt nic nie napisał',
    youSaid: 'Ty', sVoted: 'Głos oddany', lastChange: 'Zmiana w grupie', founded: '{name} zakłada grupę', iFounded: 'Grupa założona', cameIn: 'Dołącza: {name}', sPhoto: 'Zdjęcie', sVoice: 'Nagranie', sSticker: 'Naklejka', sEta: 'W drodze', sHere: 'Jestem tu', sDraw: 'Losowanie', sPoll: 'Ankieta', sPlan: 'Plan', sMoment: 'Odpowiedź na relację', sRemoved: 'Wiadomość usunięta',
    unread: { one: '{count} nowa', few: '{count} nowe', many: '{count} nowych' }, pinned: 'Przypięta', muted: 'Wyciszona',

    findGroup: 'Znajdź grupę', found: 'Załóż grupę', mineCrews: 'Moje', noCrews: 'Zbierz swoich: jedno miejsce na rozmowę, plany i głosowania.', openGroups: 'Otwarte w okolicy', topic: 'Temat', noneSuch: 'Nie ma takiej grupy', noneOpen: 'Jeszcze żadnej w okolicy', noneOpenText: 'Załóż pierwszą. Inni będą mogli poprosić o wejście.',
    showAll: 'Pokaż wszystkie', foundOne: 'Załóż pierwszą', isOpen: 'Otwarta', crewMore: 'Więcej: {name}', groupAsked: 'Prośba wysłana', takeBack: 'Cofnij', full: 'Komplet', askIn: 'Poproś o wejście', wantsGroup: '{name} chce wejść do grupy {group}', toGroup: 'Do grupy: {group}', letIn: 'Wpuść',

    ranking: 'Ranking', youAreIn: 'W tym miesiącu jesteś na {place}. miejscu', seeRanking: 'Ranking tego miesiąca', allFromZero: 'W tym miesiącu wszyscy startują od zera', earnedNote: 'Zdobyte za wizyty w tym miesiącu. Wydane na nagrody też się liczą.', earnedAllNote: 'Zdobyte za wizyty od początku. Wydane na nagrody też się liczą.', you: 'Ty', inRanking: 'Pokazuj mnie w rankingu', inRankingText: 'Wyłączysz i znajomi nie zobaczą Twoich punktów.',

    seeVisits: 'Moje wizyty', seeVisitsText: 'Lokal i dzień, nigdy godzina', seePlaces: 'Ile miejsc znam', seePlacesText: 'Sama liczba, bez nazw', hiddenFrom: 'Nie widzą Twoich relacji', showAgain: 'Pokaż znowu', blocked: 'Zablokowani', cameByMe: 'Przyszli dzięki Tobie', hasBeen: 'Już po pierwszej wizycie', since: 'Znacie się od {date}',

    addTitle: 'Dodaj znajomego', showCode: 'Pokaż ten kod', copyCodeOnly: 'Kod {code}. Dotknij, żeby skopiować', codeCopied: 'Kod skopiowany', linkWorks: 'Link działa {days} dni i dla {people} osób.', linkRoom: 'Kto ma link, wchodzi prosto na ten wieczór.', theyGet: 'Za pierwszą wizytę ta osoba dostaje 100 punktów.', copyLink: 'Kopiuj link',
    knowNick: 'Znasz nick? np. ania_k', search: 'Szukaj', noSurnames: 'Po imieniu i nazwisku nie szukamy, tylko po nicku. Wyślij tej osobie link.', openCode: 'Otwórz zaproszenie', noCode: 'Nie znamy takiego kodu. Sprawdź znaki.', nickShape: 'Nick ma od 3 do 20 znaków: litery, cyfry i podkreślnik.', sentAsks: 'Czekają na odpowiedź', takeBackFrom: 'Cofnij prośbę do: {name}',

    isOpenIn: 'Otwarta: {town}', write: 'Napisz', peopleAndLook: 'Ludzie i wygląd', peopleIn: 'Ludzie', capsule: 'Kapsuła czasu', change: 'Zmień opis', openIt: 'Otwórz dla innych', openText: 'Zobaczą ją ludzie z miejscowości {town}. O wejściu decydujesz Ty.', aboutGroup: 'O czym jest', aboutHint: 'Np. co środę gramy w planszówki', save: 'Zapisz', openNow: 'Otwórz grupę', pickTopic: 'Wybierz temat', closeGroup: 'Zamknij dla innych',

    back: 'Wróć', moreOf: 'Więcej: {name}', friendGone: 'Nie ma tej strony', friendGoneText: 'Nie jesteście już znajomymi.', toFriends: 'Do znajomych', storyOf: 'Relacja: {name}', storyNew: 'Nowa relacja', eveningTogether: 'Wspólny wieczór',
    inMonth: '{place}. miejsce w tym miesiącu, z {of}', placesKnown: { one: '{count} poznane miejsce', few: '{count} poznane miejsca', many: '{count} poznanych miejsc' }, lastBeen: 'Ostatnio: {venue}', stories: 'Relacje', ourCapsules: 'Wasze kapsuły', ourCrews: 'Wspólne grupy',

    otherDay: 'Inny dzień', openPage: 'Zobacz stronę', removeBlockReport: 'Usuń, zablokuj albo zgłoś', hideMine: 'Ukrywaj moje relacje', hideMineText: 'Ta osoba się o tym nie dowie.',
  },
  en: {
    title: 'Friends', people: 'People', talks: 'Chats', groups: 'Groups', capsules: 'Time capsules', waiting: { one: '{count} new thing', other: '{count} new things' },
    makeAccount: 'Create an account', haveCode: 'I have a code', doorText: 'See which of your friends are out right now, and join them.', aloneText: 'Add someone and you’ll see when they’re out.', addFirst: 'Add your first friend',

    find: 'Find a friend', findHint: 'Name or handle', clear: 'Clear', add: 'Add', friendsAll: 'Friends', showEveryone: 'Show everyone ({count})', privacy: 'Who sees what about you',
    onMap: 'On the map', till: 'until\u00a0{time}', today: 'Today: {venue}', writeTo: 'Write to {name}',
    goThere: 'I’m coming', theyWillKnow: '{name} will hear you’ll be there at {time}', showWay: 'Show the way', leftAlready: 'Nobody’s there any more',
    youAre: 'You’re at {venue}', youAreMap: 'You’re on the map', endHere: 'I’ve left', asksIn: '{name} wants to add you', wantsIn: 'Wants to add you', accept: 'Add', refuse: 'Not now, {name}',
    nobodyHere: 'Nobody called “{word}”', inviteThem: 'Invite', lookFor: 'Look for {handle} in TAPI', noNick: 'Nobody has the handle {handle}', noNickText: 'Check the letters, or send them a link.',
    asked: 'Asked', open: 'Open', itsYou: 'That’s you',

    startNew: 'Add someone or start a chat', startTitle: 'Who with?', startText: 'One person is a chat, a few are a group.', startFirst: 'Start a chat', addPerson: 'Add someone', foundOf: { one: 'Start a group: {count} person and you', other: 'Start a group: {count} people and you' }, evening: 'Night out', eveningText: 'When and where, with a vote', capsuleText: 'Opens when the time comes',
    voteNow: 'Vote on where you’re going', leadsNow: '{venue} is leading so far', noPlaceYet: 'No place yet', addPhoto: 'Add a photo or an avatar', addPhotoText: 'Friends only see a letter for now', noCapsules: 'Hide something for later', groupsAround: 'Groups near you',

    newCrew: 'New group', findTalk: 'Find a chat', noTalksText: 'Write to someone, or invite friends out tonight.', quiet: 'Nobody has written yet',
    youSaid: 'You', sVoted: 'Voted', lastChange: 'A change in the group', founded: '{name} started the group', iFounded: 'Group started', cameIn: '{name} joined', sPhoto: 'Photo', sVoice: 'Recording', sSticker: 'Sticker', sEta: 'On the way', sHere: 'I’m here', sDraw: 'Draw', sPoll: 'Poll', sPlan: 'Plan', sMoment: 'Reply to a story', sRemoved: 'Message removed',
    unread: { one: '{count} new', other: '{count} new' }, pinned: 'Pinned', muted: 'Muted',

    findGroup: 'Find a group', found: 'Start a group', mineCrews: 'Mine', noCrews: 'Get your people together: one place for chats, plans and votes.', openGroups: 'Open near you', topic: 'Topic', noneSuch: 'No group like that', noneOpen: 'None around here yet', noneOpenText: 'Start the first one. Others will be able to ask to join.',
    showAll: 'Show all', foundOne: 'Start the first one', isOpen: 'Open', crewMore: 'More: {name}', groupAsked: 'Request sent', takeBack: 'Take back', full: 'Full', askIn: 'Ask to join', wantsGroup: '{name} wants to join {group}', toGroup: 'To: {group}', letIn: 'Let in',

    ranking: 'Ranking', youAreIn: 'You’re number {place} this month', seeRanking: 'This month’s ranking', allFromZero: 'This month everyone starts from zero', earnedNote: 'Earned for visits this month. Points spent on rewards still count.', earnedAllNote: 'Earned for visits since the start. Points spent on rewards still count.', you: 'You', inRanking: 'Show me in the ranking', inRankingText: 'Switch it off and friends won’t see your points.',

    seeVisits: 'My visits', seeVisitsText: 'The venue and the day, never the hour', seePlaces: 'How many places I know', seePlacesText: 'Just the number, no names', hiddenFrom: 'Can’t see your stories', showAgain: 'Show again', blocked: 'Blocked', cameByMe: 'Here thanks to you', hasBeen: 'Has had a first visit', since: 'Friends since {date}',

    addTitle: 'Add a friend', showCode: 'Show this code', copyCodeOnly: 'Code {code}. Touch to copy', codeCopied: 'Code copied', linkWorks: 'The link works for {days} days and {people} people.', linkRoom: 'Anyone with the link goes straight to this night out.', theyGet: 'They get 100 points for their first visit.', copyLink: 'Copy link',
    knowNick: 'Know their handle? e.g. ania_k', search: 'Search', noSurnames: 'We search by handle, not by full name. Send them a link.', openCode: 'Open the invitation', noCode: 'We don’t know this code. Check the characters.', nickShape: 'A handle has 3 to 20 characters: letters, digits and underscores.', sentAsks: 'Waiting for an answer', takeBackFrom: 'Take back the request to {name}',

    isOpenIn: 'Open in {town}', write: 'Write', peopleAndLook: 'People and look', peopleIn: 'People', capsule: 'Time capsule', change: 'Edit description', openIt: 'Open it to others', openText: 'People in {town} will see it. You decide who gets in.', aboutGroup: 'What it’s about', aboutHint: 'E.g. board games every Wednesday', save: 'Save', openNow: 'Open the group', pickTopic: 'Pick a topic', closeGroup: 'Close it to others',

    back: 'Back', moreOf: 'More: {name}', friendGone: 'This page isn’t here', friendGoneText: 'You’re no longer friends.', toFriends: 'To friends', storyOf: 'Story: {name}', storyNew: 'New story', eveningTogether: 'Night out together',
    inMonth: 'Number {place} of {of} this month', placesKnown: { one: '{count} place discovered', other: '{count} places discovered' }, lastBeen: 'Last visit: {venue}', stories: 'Stories', ourCapsules: 'Your capsules', ourCrews: 'Groups in common',

    otherDay: 'Another day', openPage: 'See their page', removeBlockReport: 'Remove, block or report', hideMine: 'Hide my stories', hideMineText: 'They won’t find out.',
  },
  it: {
    title: 'Amici', people: 'Persone', talks: 'Chat', groups: 'Gruppi', capsules: 'Capsule del tempo', waiting: { one: '{count} novità', other: '{count} novità' },
    makeAccount: 'Crea un account', haveCode: 'Ho un codice', doorText: 'Guarda chi dei tuoi è in giro adesso e raggiungilo.', aloneText: 'Aggiungi qualcuno e vedrai quando è in giro.', addFirst: 'Aggiungi il primo amico',

    find: 'Trova un amico', findHint: 'Nome o nick', clear: 'Cancella', add: 'Aggiungi', friendsAll: 'Amici', showEveryone: 'Mostra tutti ({count})', privacy: 'Chi vede cosa di te',
    onMap: 'Sulla mappa', till: 'fino alle\u00a0{time}', today: 'Oggi: {venue}', writeTo: 'Scrivi a {name}',
    goThere: 'Arrivo', theyWillKnow: '{name} saprà che arrivi alle {time}', showWay: 'Mostra la strada', leftAlready: 'Non c’è più nessuno',
    youAre: 'Sei da {venue}', youAreMap: 'Sei sulla mappa', endHere: 'Non sono più qui', asksIn: '{name} vuole aggiungerti', wantsIn: 'Vuole aggiungerti', accept: 'Aggiungi', refuse: 'Non ora, {name}',
    nobodyHere: 'Nessuno si chiama “{word}”', inviteThem: 'Invita', lookFor: 'Cerca {handle} su TAPI', noNick: 'Nessuno ha il nick {handle}', noNickText: 'Controlla le lettere o manda un link.',
    asked: 'Inviata', open: 'Apri', itsYou: 'Sei tu',

    startNew: 'Aggiungi qualcuno o inizia una chat', startTitle: 'Con chi?', startText: 'Una persona è una chat, più persone un gruppo.', startFirst: 'Inizia una chat', addPerson: 'Aggiungi', foundOf: { one: 'Crea un gruppo: {count} persona e tu', other: 'Crea un gruppo: {count} persone e tu' }, evening: 'Serata', eveningText: 'Quando e dove, con una votazione', capsuleText: 'La aprite più avanti',
    voteNow: 'Vota dove andate', leadsNow: 'Per ora è in testa {venue}', noPlaceYet: 'Ancora nessun posto', addPhoto: 'Aggiungi una foto o un avatar', addPhotoText: 'Per ora gli amici vedono solo una lettera', noCapsules: 'Nascondete qualcosa per dopo', groupsAround: 'Gruppi in zona',

    newCrew: 'Nuovo gruppo', findTalk: 'Trova una chat', noTalksText: 'Scrivi a qualcuno o raduna un gruppo per la serata.', quiet: 'Nessuno ha ancora scritto',
    youSaid: 'Tu', sVoted: 'Voto dato', lastChange: 'Una novità nel gruppo', founded: '{name} ha creato il gruppo', iFounded: 'Gruppo creato', cameIn: '{name} è nel gruppo', sPhoto: 'Foto', sVoice: 'Registrazione', sSticker: 'Adesivo', sEta: 'In arrivo', sHere: 'Sono qui', sDraw: 'Sorteggio', sPoll: 'Sondaggio', sPlan: 'Piano', sMoment: 'Risposta a una storia', sRemoved: 'Messaggio rimosso',
    unread: { one: '{count} nuovo', other: '{count} nuovi' }, pinned: 'In alto', muted: 'Silenziata',

    findGroup: 'Trova un gruppo', found: 'Crea un gruppo', mineCrews: 'I miei', noCrews: 'Raduna i tuoi: un posto solo per chat, piani e voti.', openGroups: 'Aperti in zona', topic: 'Tema', noneSuch: 'Nessun gruppo così', noneOpen: 'Ancora nessuno in zona', noneOpenText: 'Crea il primo. Gli altri potranno chiedere di entrare.',
    showAll: 'Mostra tutti', foundOne: 'Crea il primo', isOpen: 'Aperto', crewMore: 'Altro: {name}', groupAsked: 'Richiesta inviata', takeBack: 'Annulla', full: 'Al completo', askIn: 'Chiedi di entrare', wantsGroup: '{name} vuole entrare in {group}', toGroup: 'Nel gruppo: {group}', letIn: 'Fai entrare',

    ranking: 'Classifica', youAreIn: 'Questo mese sei al {place}º posto', seeRanking: 'La classifica del mese', allFromZero: 'Questo mese si parte tutti da zero', earnedNote: 'Guadagnati con le visite di questo mese. Contano anche quelli spesi in premi.', earnedAllNote: 'Guadagnati con le visite, da sempre. Contano anche quelli spesi in premi.', you: 'Tu', inRanking: 'Mostrami in classifica', inRankingText: 'Se lo spegni gli amici non vedono i tuoi punti.',

    seeVisits: 'Le mie visite', seeVisitsText: 'Il locale e il giorno, mai l’ora', seePlaces: 'Quanti posti conosco', seePlacesText: 'Solo il numero, senza nomi', hiddenFrom: 'Non vedono le tue storie', showAgain: 'Mostra di nuovo', blocked: 'Bloccati', cameByMe: 'Arrivati grazie a te', hasBeen: 'Ha già fatto la prima visita', since: 'Amici dal {date}',

    addTitle: 'Aggiungi un amico', showCode: 'Mostra questo codice', copyCodeOnly: 'Codice {code}. Tocca per copiarlo', codeCopied: 'Codice copiato', linkWorks: 'Il link vale {days} giorni e per {people} persone.', linkRoom: 'Chi ha il link entra direttamente in questa serata.', theyGet: 'Per la prima visita riceve 100 punti.', copyLink: 'Copia il link',
    knowNick: 'Conosci il nick? es. ania_k', search: 'Cerca', noSurnames: 'Cerchiamo per nick, non per nome e cognome. Manda un link.', openCode: 'Apri l’invito', noCode: 'Non conosciamo questo codice. Controlla i caratteri.', nickShape: 'Il nick ha da 3 a 20 caratteri: lettere, cifre e trattino basso.', sentAsks: 'In attesa di risposta', takeBackFrom: 'Annulla la richiesta a {name}',

    isOpenIn: 'Aperto a {town}', write: 'Scrivi', peopleAndLook: 'Persone e aspetto', peopleIn: 'Persone', capsule: 'Capsula del tempo', change: 'Cambia la descrizione', openIt: 'Aprilo agli altri', openText: 'Lo vedrà chi è a {town}. Chi entra lo decidi tu.', aboutGroup: 'Di cosa si tratta', aboutHint: 'Es. giochi da tavolo ogni mercoledì', save: 'Salva', openNow: 'Apri il gruppo', pickTopic: 'Scegli un tema', closeGroup: 'Chiudilo agli altri',

    back: 'Indietro', moreOf: 'Altro: {name}', friendGone: 'Questa pagina non c’è', friendGoneText: 'Non siete più amici.', toFriends: 'Agli amici', storyOf: 'Storia: {name}', storyNew: 'Nuova storia', eveningTogether: 'Serata insieme',
    inMonth: '{place}º posto su {of} questo mese', placesKnown: { one: '{count} posto scoperto', other: '{count} posti scoperti' }, lastBeen: 'Ultima visita: {venue}', stories: 'Storie', ourCapsules: 'Le vostre capsule', ourCrews: 'I vostri gruppi',

    otherDay: 'Un altro giorno', openPage: 'Vedi la pagina', removeBlockReport: 'Rimuovi, blocca o segnala', hideMine: 'Nascondi le mie storie', hideMineText: 'Non lo saprà.',
  },
});
