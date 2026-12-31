/** Words of „Znajomi”: people, conversations, groups, a friend's page. The older sheets keep theirs in `copy.ts`. */
import { defineCopy } from '../../i18n/core';

export const words = defineCopy({
  pl: {
    title: 'Znajomi', people: 'Ludzie', talks: 'Rozmowy', groups: 'Grupy', capsules: 'Kapsuły', waiting: { one: '{count} nowa rzecz', few: '{count} nowe rzeczy', many: '{count} nowych rzeczy' },
    enter: 'Wejdź', haveCode: 'Mam kod', doorText: 'Twoi ludzie i wszystko, co robicie razem.', door1: 'Zobacz, kto dziś gdzie jest', door2: 'Umówcie się i zagłosujcie', door3: 'Pokażcie, jak było', door4: 'Schowajcie coś na później',

    find: 'Znajdź znajomego', findHint: 'Imię albo nick', clear: 'Wyczyść', add: 'Dodaj', friendsAll: 'Wszyscy', privacy: 'Kto co o Tobie widzi',
    onMap: 'Na mapie', till: 'do {time}', today: 'Dziś: {venue}', level: 'Poziom {level}', writeTo: 'Napisz do: {name}', coming: 'Czekają na Ciebie o {time}', comeAt: 'Będę o {time}',
    youAre: 'Jesteś w: {venue}', youAreMap: 'Jesteś na mapie', endHere: 'Już mnie nie ma', asksIn: '{name} chce Cię dodać', wantsIn: 'Chce Cię dodać do znajomych', accept: 'Dodaj', refuse: 'Nie teraz, {name}',
    nobodyHere: 'Nie ma nikogo o nazwie „{word}”', inviteThem: 'Zaproś', lookFor: 'Szukaj {handle} w TAPI', noNick: 'Nikt nie ma nicku {handle}', noNickText: 'Sprawdź litery albo wyślij link.',
    asked: 'Zapytano', open: 'Otwórz', askedShort: 'Zapytano', itsYou: 'To Ty', alone: 'Tu będą Twoi ludzie', aloneText: 'Dodaj kogoś po nicku, kodem QR albo linkiem.', addFirst: 'Dodaj pierwszą osobę',

    newCrew: 'Nowa ekipa', newEvening: 'Wieczór', findTalk: 'Znajdź rozmowę', noTalks: 'Jeszcze cicho', noTalksText: 'Napisz do kogoś albo zbierz ekipę.', quiet: 'Jeszcze nikt nic nie napisał',
    youSaid: 'Ty', sVoted: 'Głos oddany', lastChange: 'Zmiana w ekipie', sPhoto: 'Zdjęcie', sVoice: 'Nagranie', sSticker: 'Naklejka', sEta: 'W drodze', sHere: 'Jestem tu', sDraw: 'Losowanie', sPoll: 'Ankieta', sPlan: 'Plan', sMoment: 'Odpowiedź na relację', sRemoved: 'Wiadomość usunięta',
    unread: { one: '{count} nowa', few: '{count} nowe', many: '{count} nowych' }, pinned: 'Przypięta', muted: 'Wyciszona', whereTo: 'Gdzie idziemy?', votes: { one: '{count} głos', few: '{count} głosy', many: '{count} głosów' }, leads: 'Prowadzi', propose: 'Zaproponuj miejsce',

    findGroup: 'Znajdź grupę', found: 'Załóż grupę', mineCrews: 'Moje', noCrews: 'Zbierz swoich: jedno miejsce na rozmowę, plany i głosowania.', openGroups: 'Otwarte w okolicy', topic: 'Temat', noneSuch: 'Nie ma takiej grupy', noneOpen: 'Jeszcze żadnej w okolicy', noneOpenText: 'Załóż pierwszą. Inni będą mogli poprosić o wejście.',
    showAll: 'Pokaż wszystkie', foundOne: 'Załóż pierwszą', isOpen: 'Otwarta', crewMore: 'Więcej: {name}', groupAsked: 'Prośba wysłana', takeBack: 'Cofnij', full: 'Komplet', askIn: 'Poproś o wejście', wantsGroup: '{name} chce wejść do grupy {group}', toGroup: 'Do grupy: {group}', letIn: 'Wpuść',

    ranking: 'Ranking', youAreIn: 'Jesteś na {place}. miejscu', thisMonth: 'W tym miesiącu', steps: 'Jak to działa', step1: 'Wysyłasz link', step2: 'Znajomy dołącza', step3: 'Widzicie się tutaj', earnedMonth: 'Zdobyte w tym miesiącu', earnedNote: 'Zdobyte za wizyty w tym miesiącu. Wydane na nagrody też się liczą.', earnedAllNote: 'Zdobyte za wizyty od początku. Wydane na nagrody też się liczą.', you: 'Ty', inRanking: 'Pokazuj mnie w rankingu', inRankingText: 'Wyłączysz i znajomi nie zobaczą Twoich punktów.',

    seeVisits: 'Moje wizyty', seeVisitsText: 'Lokal i dzień, nigdy godzina', seePlaces: 'Ile miejsc znam', seePlacesText: 'Sama liczba, bez nazw', hiddenFrom: 'Nie widzą Twoich relacji', showAgain: 'Pokaż znowu', blocked: 'Zablokowani', cameByMe: 'Przyszli dzięki Tobie', hasBeen: 'Już po pierwszej wizycie', since: 'Znacie się od {date}',

    addTitle: 'Dodaj znajomego', copyCodeOnly: 'Kod {code}. Dotknij, żeby skopiować', codeCopied: 'Kod skopiowany', linkWorks: 'Link działa {days} dni i dla {people} osób.', linkRoom: 'Kto ma link, wchodzi prosto na ten wieczór.', theyGet: 'Za pierwszą wizytę ta osoba dostaje 100 punktów.', copyLink: 'Kopiuj link',
    nick: 'Nick, np. ola_je', nickShape: 'Nick ma od 3 do 20 znaków: litery, cyfry i podkreślnik.', sentAsks: 'Czekają na odpowiedź', takeBackFrom: 'Cofnij prośbę do: {name}',

    isOpenIn: 'Otwarta: {town}', write: 'Napisz', peopleAndLook: 'Ludzie i wygląd', peopleIn: 'Ludzie', capsule: 'Kapsuła czasu', change: 'Zmień opis', openIt: 'Otwórz dla innych', openText: 'Zobaczą ją ludzie z miejscowości {town}. O wejściu decydujesz Ty.', aboutGroup: 'O czym jest', aboutHint: 'Np. co środę gramy w planszówki', save: 'Zapisz', openNow: 'Otwórz grupę', pickTopic: 'Wybierz temat', closeGroup: 'Zamknij dla innych',

    back: 'Wróć', moreOf: 'Więcej: {name}', friendGone: 'Nie ma tej strony', friendGoneText: 'Nie jesteście już znajomymi.', toFriends: 'Do znajomych', storyOf: 'Relacja: {name}', storyNew: 'Nowa relacja', isNow: 'Teraz tutaj', join: 'Dołączam', invite: 'Zaproś',
    inMonth: { one: 'miejsce w miesiącu, z {of}', few: 'miejsce w miesiącu, z {of}', many: 'miejsce w miesiącu, z {of}' }, placesKnown: { one: 'poznane miejsce', few: 'poznane miejsca', many: 'poznanych miejsc' }, sinceShort: 'znacie się od {date}', lastBeen: 'Ostatnio tutaj', stories: 'Relacje', ourCapsules: 'Wasze kapsuły', ourCrews: 'Wasze ekipy',

    otherDay: 'Inny dzień', openPage: 'Zobacz stronę', hideMine: 'Ukrywaj moje relacje', hideMineText: 'Ta osoba się o tym nie dowie.',
  },
  en: {
    title: 'Friends', people: 'People', talks: 'Chats', groups: 'Groups', capsules: 'Capsules', waiting: { one: '{count} new thing', other: '{count} new things' },
    enter: 'Come in', haveCode: 'I have a code', doorText: 'Your people, and everything you do together.', door1: 'See who’s where today', door2: 'Make plans and vote', door3: 'Show how it was', door4: 'Hide something for later',

    find: 'Find a friend', findHint: 'Name or handle', clear: 'Clear', add: 'Add', friendsAll: 'Everyone', privacy: 'Who sees what about you',
    onMap: 'On the map', till: 'until {time}', today: 'Today: {venue}', level: 'Level {level}', writeTo: 'Write to {name}', coming: 'They expect you at {time}', comeAt: 'I’ll be there at {time}',
    youAre: 'You’re at {venue}', youAreMap: 'You’re on the map', endHere: 'I’ve left', asksIn: '{name} wants to add you', wantsIn: 'Wants to be your friend', accept: 'Add', refuse: 'Not now, {name}',
    nobodyHere: 'Nobody called “{word}”', inviteThem: 'Invite', lookFor: 'Look for {handle} in TAPI', noNick: 'Nobody has the handle {handle}', noNickText: 'Check the letters, or send them a link.',
    asked: 'Asked', open: 'Open', askedShort: 'Asked', itsYou: 'That’s you', alone: 'Your people go here', aloneText: 'Add someone by handle, QR code or link.', addFirst: 'Add your first friend',

    newCrew: 'New crew', newEvening: 'Night out', findTalk: 'Find a chat', noTalks: 'Quiet so far', noTalksText: 'Write to someone, or get a crew together.', quiet: 'Nobody has written yet',
    youSaid: 'You', sVoted: 'Voted', lastChange: 'A change in the crew', sPhoto: 'Photo', sVoice: 'Recording', sSticker: 'Sticker', sEta: 'On the way', sHere: 'I’m here', sDraw: 'Draw', sPoll: 'Poll', sPlan: 'Plan', sMoment: 'Reply to a story', sRemoved: 'Message removed',
    unread: { one: '{count} new', other: '{count} new' }, pinned: 'Pinned', muted: 'Muted', whereTo: 'Where are we going?', votes: { one: '{count} vote', other: '{count} votes' }, leads: 'Leading', propose: 'Suggest a place',

    findGroup: 'Find a group', found: 'Start a group', mineCrews: 'Mine', noCrews: 'Get your people together: one place for chats, plans and votes.', openGroups: 'Open near you', topic: 'Topic', noneSuch: 'No group like that', noneOpen: 'None around here yet', noneOpenText: 'Start the first one. Others will be able to ask to join.',
    showAll: 'Show all', foundOne: 'Start the first one', isOpen: 'Open', crewMore: 'More: {name}', groupAsked: 'Request sent', takeBack: 'Take back', full: 'Full', askIn: 'Ask to join', wantsGroup: '{name} wants to join {group}', toGroup: 'To: {group}', letIn: 'Let in',

    ranking: 'Ranking', youAreIn: 'You’re number {place}', thisMonth: 'This month', steps: 'How it works', step1: 'You send the link', step2: 'Your friend joins', step3: 'You see each other here', earnedMonth: 'Earned this month', earnedNote: 'Earned for visits this month. Points spent on rewards still count.', earnedAllNote: 'Earned for visits since the start. Points spent on rewards still count.', you: 'You', inRanking: 'Show me in the ranking', inRankingText: 'Switch it off and friends won’t see your points.',

    seeVisits: 'My visits', seeVisitsText: 'The venue and the day, never the hour', seePlaces: 'How many places I know', seePlacesText: 'Just the number, no names', hiddenFrom: 'Can’t see your stories', showAgain: 'Show again', blocked: 'Blocked', cameByMe: 'Here thanks to you', hasBeen: 'Has had a first visit', since: 'Friends since {date}',

    addTitle: 'Add a friend', copyCodeOnly: 'Code {code}. Touch to copy', codeCopied: 'Code copied', linkWorks: 'The link works for {days} days and {people} people.', linkRoom: 'Anyone with the link goes straight to this night out.', theyGet: 'They get 100 points for their first visit.', copyLink: 'Copy link',
    nick: 'Handle, e.g. ola_eats', nickShape: 'A handle has 3 to 20 characters: letters, digits and underscores.', sentAsks: 'Waiting for an answer', takeBackFrom: 'Take back the request to {name}',

    isOpenIn: 'Open in {town}', write: 'Write', peopleAndLook: 'People and look', peopleIn: 'People', capsule: 'Time capsule', change: 'Edit description', openIt: 'Open it to others', openText: 'People in {town} will see it. You decide who gets in.', aboutGroup: 'What it’s about', aboutHint: 'E.g. board games every Wednesday', save: 'Save', openNow: 'Open the group', pickTopic: 'Pick a topic', closeGroup: 'Close it to others',

    back: 'Back', moreOf: 'More: {name}', friendGone: 'This page isn’t here', friendGoneText: 'You’re no longer friends.', toFriends: 'To friends', storyOf: 'Story: {name}', storyNew: 'New story', isNow: 'Here right now', join: 'I’m joining', invite: 'Invite',
    inMonth: { one: 'this month, out of {of}', other: 'this month, out of {of}' }, placesKnown: { one: 'place discovered', other: 'places discovered' }, sinceShort: 'friends since {date}', lastBeen: 'Last seen at', stories: 'Stories', ourCapsules: 'Your capsules', ourCrews: 'Your crews',

    otherDay: 'Another day', openPage: 'See their page', hideMine: 'Hide my stories', hideMineText: 'They won’t find out.',
  },
  it: {
    title: 'Amici', people: 'Persone', talks: 'Chat', groups: 'Gruppi', capsules: 'Capsule', waiting: { one: '{count} novità', other: '{count} novità' },
    enter: 'Entra', haveCode: 'Ho un codice', doorText: 'La tua gente e tutto quello che fate insieme.', door1: 'Guarda chi è dove, oggi', door2: 'Organizzatevi e votate', door3: 'Fate vedere com’è andata', door4: 'Nascondete qualcosa per dopo',

    find: 'Trova un amico', findHint: 'Nome o nick', clear: 'Cancella', add: 'Aggiungi', friendsAll: 'Tutti', privacy: 'Chi vede cosa di te',
    onMap: 'Sulla mappa', till: 'fino alle {time}', today: 'Oggi: {venue}', level: 'Livello {level}', writeTo: 'Scrivi a {name}', coming: 'Ti aspettano alle {time}', comeAt: 'Arrivo alle {time}',
    youAre: 'Sei da {venue}', youAreMap: 'Sei sulla mappa', endHere: 'Non sono più qui', asksIn: '{name} vuole aggiungerti', wantsIn: 'Vuole aggiungerti agli amici', accept: 'Aggiungi', refuse: 'Non ora, {name}',
    nobodyHere: 'Nessuno si chiama “{word}”', inviteThem: 'Invita', lookFor: 'Cerca {handle} su TAPI', noNick: 'Nessuno ha il nick {handle}', noNickText: 'Controlla le lettere o manda un link.',
    asked: 'Richiesta inviata', open: 'Apri', askedShort: 'Inviata', itsYou: 'Sei tu', alone: 'Qui ci sarà la tua gente', aloneText: 'Aggiungi qualcuno con il nick, il codice QR o un link.', addFirst: 'Aggiungi il primo amico',

    newCrew: 'Nuovo gruppo', newEvening: 'Serata', findTalk: 'Trova una chat', noTalks: 'Per ora silenzio', noTalksText: 'Scrivi a qualcuno o raduna un gruppo.', quiet: 'Nessuno ha ancora scritto',
    youSaid: 'Tu', sVoted: 'Voto dato', lastChange: 'Una novità nel gruppo', sPhoto: 'Foto', sVoice: 'Registrazione', sSticker: 'Adesivo', sEta: 'In arrivo', sHere: 'Sono qui', sDraw: 'Sorteggio', sPoll: 'Sondaggio', sPlan: 'Piano', sMoment: 'Risposta a una storia', sRemoved: 'Messaggio rimosso',
    unread: { one: '{count} nuovo', other: '{count} nuovi' }, pinned: 'In alto', muted: 'Silenziata', whereTo: 'Dove andiamo?', votes: { one: '{count} voto', other: '{count} voti' }, leads: 'In testa', propose: 'Proponi un posto',

    findGroup: 'Trova un gruppo', found: 'Crea un gruppo', mineCrews: 'I miei', noCrews: 'Raduna i tuoi: un posto solo per chat, piani e voti.', openGroups: 'Aperti in zona', topic: 'Tema', noneSuch: 'Nessun gruppo così', noneOpen: 'Ancora nessuno in zona', noneOpenText: 'Crea il primo. Gli altri potranno chiedere di entrare.',
    showAll: 'Mostra tutti', foundOne: 'Crea il primo', isOpen: 'Aperto', crewMore: 'Altro: {name}', groupAsked: 'Richiesta inviata', takeBack: 'Annulla', full: 'Al completo', askIn: 'Chiedi di entrare', wantsGroup: '{name} vuole entrare in {group}', toGroup: 'Nel gruppo: {group}', letIn: 'Fai entrare',

    ranking: 'Classifica', youAreIn: 'Sei al {place}º posto', thisMonth: 'Questo mese', steps: 'Come funziona', step1: 'Mandi il link', step2: 'Il tuo amico entra', step3: 'Vi vedete qui', earnedMonth: 'Guadagnati questo mese', earnedNote: 'Guadagnati con le visite di questo mese. Contano anche quelli spesi in premi.', earnedAllNote: 'Guadagnati con le visite, da sempre. Contano anche quelli spesi in premi.', you: 'Tu', inRanking: 'Mostrami in classifica', inRankingText: 'Se lo spegni gli amici non vedono i tuoi punti.',

    seeVisits: 'Le mie visite', seeVisitsText: 'Il locale e il giorno, mai l’ora', seePlaces: 'Quanti posti conosco', seePlacesText: 'Solo il numero, senza nomi', hiddenFrom: 'Non vedono le tue storie', showAgain: 'Mostra di nuovo', blocked: 'Bloccati', cameByMe: 'Arrivati grazie a te', hasBeen: 'Ha già fatto la prima visita', since: 'Amici dal {date}',

    addTitle: 'Aggiungi un amico', copyCodeOnly: 'Codice {code}. Tocca per copiarlo', codeCopied: 'Codice copiato', linkWorks: 'Il link vale {days} giorni e per {people} persone.', linkRoom: 'Chi ha il link entra direttamente in questa serata.', theyGet: 'Per la prima visita riceve 100 punti.', copyLink: 'Copia il link',
    nick: 'Nick, es. ola_mangia', nickShape: 'Il nick ha da 3 a 20 caratteri: lettere, cifre e trattino basso.', sentAsks: 'In attesa di risposta', takeBackFrom: 'Annulla la richiesta a {name}',

    isOpenIn: 'Aperto a {town}', write: 'Scrivi', peopleAndLook: 'Persone e aspetto', peopleIn: 'Persone', capsule: 'Capsula del tempo', change: 'Cambia la descrizione', openIt: 'Aprilo agli altri', openText: 'Lo vedrà chi è a {town}. Chi entra lo decidi tu.', aboutGroup: 'Di cosa si tratta', aboutHint: 'Es. giochi da tavolo ogni mercoledì', save: 'Salva', openNow: 'Apri il gruppo', pickTopic: 'Scegli un tema', closeGroup: 'Chiudilo agli altri',

    back: 'Indietro', moreOf: 'Altro: {name}', friendGone: 'Questa pagina non c’è', friendGoneText: 'Non siete più amici.', toFriends: 'Agli amici', storyOf: 'Storia: {name}', storyNew: 'Nuova storia', isNow: 'Adesso è qui', join: 'Arrivo', invite: 'Invita',
    inMonth: { one: 'nel mese, su {of}', other: 'nel mese, su {of}' }, placesKnown: { one: 'posto scoperto', other: 'posti scoperti' }, sinceShort: 'amici dal {date}', lastBeen: 'Visto da', stories: 'Storie', ourCapsules: 'Le vostre capsule', ourCrews: 'I vostri gruppi',

    otherDay: 'Un altro giorno', openPage: 'Vedi la pagina', hideMine: 'Nascondi le mie storie', hideMineText: 'Non lo saprà.',
  },
});
