import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    // the card with a question
    accept: 'Przyjmij', decline: 'Odmów', accepted: 'Przyjęta', accepting: 'Przyjmuję', declining: 'Odmawiam', declined: 'Odmowa', takeBack: 'Odwołaj', acceptAnyway: 'Przyjmij jednak',
    changed: 'Ktoś już odpowiedział', people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' },
    // reasons
    whyDecline: 'Dlaczego nie?', whyCancel: 'Dlaczego odwołujesz?', noRoom: 'Brak miejsc', closing: 'Zamknięte', other: 'Inny powód', ownWords: 'Napisz gościowi', sendReason: 'Wyślij gościowi',
    reasonRoom: 'Nie mamy już wolnych miejsc o tej porze.', reasonClosed: 'O tej porze jesteśmy zamknięci.',
    // the day
    add: 'Dopisz', rules: 'Zasady', day: 'Dzień', guests: { one: 'gość', few: 'goście', many: 'gości' }, bookings: { one: '{count} rezerwacja', few: '{count} rezerwacje', many: '{count} rezerwacji' },
    waits: 'czeka {count}', waitElsewhere: 'Czeka {count}, {day}', seats: '{taken} z {seats}', seatsLabel: '{time}, zajęte {taken} z {seats} miejsc', night: 'Po północy',
    freeDay: 'Pusto', freeDayText: 'Ktoś dzwoni? Dopisz rezerwację.', closedDay: 'Zamknięte', closedDayText: 'Tego dnia lokal jest zamknięty.',
    proTitle: 'Stoliki\nz PRO', proText: 'Goście rezerwują w aplikacji. Bez prowizji.', noPlan: 'Nowe tylko z PRO', noPlanText: 'Te, które już masz, prowadzisz dalej.', off: 'Goście nie rezerwują', offText: 'Włącz rezerwacje',
    // one booking
    call: 'Zadzwoń', came: 'Przyszli', missed: 'Nie przyszli', cancel: 'Odwołaj', note: 'Notatka dla zespołu', saveNote: 'Zapisz notatkę', noteSaved: 'Zapisane', manual: 'Wpis z telefonu',
    cameFrom: '„Przyszli” zaznaczysz od {time}.', gone: 'Nie ma już tej rezerwacji', byGuest: 'Odwołana przez gościa', cancelled: 'Odwołana', byVenue: 'Odwołana przez lokal', show: 'Pokaż rezerwację: {time}, {name}, {people}',
    // by hand
    newOne: 'Dopisz', when: 'Kiedy', time: 'Godzina', earlier: 'Wcześniej', later: 'Później', party: 'Ile osób', name: 'Imię', phone: 'Telefon, jeśli jest', save: 'Dopisz', saved: 'Dopisane', missing: { one: 'Brakuje {count} miejsca', few: 'Brakuje {count} miejsc', many: 'Brakuje {count} miejsc' }, overbook: 'Wpisz mimo to',
    // rules
    rulesTitle: 'Zasady', title: 'Rezerwacje', onNow: 'Przyjmujemy', onElse: 'Wstrzymaj', offElse: 'Włącz', offNow: 'Wstrzymane', taking: 'Rezerwacje w aplikacji', seatsWord: { one: 'miejsce', few: 'miejsca', many: 'miejsc' },
    stay: 'Stolik na', maxParty: 'Największa grupa', lead: 'Z wyprzedzeniem', leadNone: 'do ostatniej chwili', auto: 'Bez pytania do', autoNone: 'pytaj zawsze', slot: 'Co ile godzina', slotText: 'co {count} min',
    hours: 'Kiedy można rezerwować', asVenue: 'Jak otwarte', own: 'Inne godziny', saveRules: 'Zapisz', rulesSaved: 'Zapisane', over: { one: '{count} rezerwacja nie mieści się w nowych miejscach. Zostaje, jak była.', few: '{count} rezerwacje nie mieszczą się w nowych miejscach. Zostają, jak były.', many: '{count} rezerwacji nie mieści się w nowych miejscach. Zostają, jak były.' },
    onlyOwner: 'Zasady zmienia właściciel.', plans: 'Zobacz plany', unsaved: 'Najpierw zapisz albo cofnij zmiany', drop: 'Porzuć',
  },
  en: {
    accept: 'Accept', decline: 'Decline', accepted: 'Accepted', accepting: 'Accepting', declining: 'Declining', declined: 'Declined', takeBack: 'Cancel it', acceptAnyway: 'Accept after all',
    changed: 'Someone has already answered', people: { one: '{count} person', other: '{count} people' },
    whyDecline: 'Why not?', whyCancel: 'Why cancel?', noRoom: 'No room', closing: 'Closed', other: 'Another reason', ownWords: 'Write to the guest', sendReason: 'Send to the guest',
    reasonRoom: 'We have no free tables at that time.', reasonClosed: 'We are closed at that time.',
    add: 'Add', rules: 'Rules', day: 'Day', guests: { one: 'guest', other: 'guests' }, bookings: { one: '{count} booking', other: '{count} bookings' },
    waits: '{count} waiting', waitElsewhere: '{count} waiting, {day}', seats: '{taken} of {seats}', seatsLabel: '{time}, {taken} of {seats} seats taken', night: 'After midnight',
    freeDay: 'Empty', freeDayText: 'Someone on the phone? Add the booking.', closedDay: 'Closed', closedDayText: 'The venue is shut that day.',
    proTitle: 'Tables\nwith PRO', proText: 'Guests book in the app. No commission.', noPlan: 'New ones need PRO', noPlanText: 'You keep running the ones you have.', off: 'Guests cannot book', offText: 'Turn bookings on',
    call: 'Call', came: 'Arrived', missed: 'No-show', cancel: 'Cancel', note: 'Note for the team', saveNote: 'Save the note', noteSaved: 'Saved', manual: 'Added by hand',
    cameFrom: 'You can mark “Arrived” from {time}.', gone: 'This booking is gone.', byGuest: 'Cancelled by the guest', cancelled: 'Cancelled', byVenue: 'Cancelled by the venue', show: 'Show the booking: {time}, {name}, {people}',
    newOne: 'Add', when: 'When', time: 'Time', earlier: 'Earlier', later: 'Later', party: 'How many people', name: 'Name', phone: 'Phone, if any', save: 'Add it', saved: 'Added', missing: { one: '{count} seat short', other: '{count} seats short' }, overbook: 'Add it anyway',
    rulesTitle: 'Rules', title: 'Bookings', onNow: 'Taking bookings', onElse: 'Pause', offElse: 'Turn on', offNow: 'Paused', taking: 'Bookings in the app', seatsWord: { one: 'seat', other: 'seats' },
    stay: 'A table for', maxParty: 'Largest group', lead: 'Notice we need', leadNone: 'until the last moment', auto: 'Accept by itself up to', autoNone: 'always ask', slot: 'A slot every', slotText: 'every {count} min',
    hours: 'When guests can book', asVenue: 'While open', own: 'Other hours', saveRules: 'Save', rulesSaved: 'Saved', over: { one: '{count} booking does not fit the new number of seats. It stays as it was.', other: '{count} bookings do not fit the new number of seats. They stay as they were.' },
    onlyOwner: 'The owner changes the rules.', plans: 'See the plans', unsaved: 'Save or drop the changes first', drop: 'Drop',
  },
  it: {
    accept: 'Accetta', decline: 'Rifiuta', accepted: 'Accettata', accepting: 'Accetto', declining: 'Rifiuto', declined: 'Rifiutata', takeBack: 'Disdici', acceptAnyway: 'Accetta comunque',
    changed: 'Qualcuno ha già risposto', people: { one: '{count} persona', other: '{count} persone' },
    whyDecline: 'Perché no?', whyCancel: 'Perché disdici?', noRoom: 'Pieno', closing: 'Chiuso', other: 'Altro motivo', ownWords: 'Scrivi all’ospite', sendReason: 'Invia all’ospite',
    reasonRoom: 'A quell’ora non abbiamo più posti.', reasonClosed: 'A quell’ora siamo chiusi.',
    add: 'Aggiungi', rules: 'Regole', day: 'Giorno', guests: { one: 'ospite', other: 'ospiti' }, bookings: { one: '{count} prenotazione', other: '{count} prenotazioni' },
    waits: '{count} attesa', waitElsewhere: '{count} in attesa, {day}', seats: '{taken} su {seats}', seatsLabel: '{time}, occupati {taken} posti su {seats}', night: 'Dopo mezzanotte',
    freeDay: 'Vuoto', freeDayText: 'Qualcuno al telefono? Aggiungi la prenotazione.', closedDay: 'Chiuso', closedDayText: 'Quel giorno il locale è chiuso.',
    proTitle: 'Tavoli\ncon PRO', proText: 'Gli ospiti prenotano nell’app. Zero commissioni.', noPlan: 'Le nuove solo con PRO', noPlanText: 'Quelle che hai restano tue.', off: 'Gli ospiti non prenotano', offText: 'Attiva le prenotazioni',
    call: 'Chiama', came: 'Arrivati', missed: 'Assenti', cancel: 'Disdici', note: 'Nota per il team', saveNote: 'Salva la nota', noteSaved: 'Salvata', manual: 'Inserita a mano',
    cameFrom: 'Potrai segnare “Arrivati” dalle {time}.', gone: 'Questa prenotazione non c’è più.', byGuest: 'Disdetta dall’ospite', cancelled: 'Disdetta', byVenue: 'Disdetta dal locale', show: 'Mostra la prenotazione: {time}, {name}, {people}',
    newOne: 'Aggiungi', when: 'Quando', time: 'Ora', earlier: 'Prima', later: 'Dopo', party: 'Quante persone', name: 'Nome', phone: 'Telefono, se c’è', save: 'Aggiungi', saved: 'Aggiunta', missing: { one: 'Manca {count} posto', other: 'Mancano {count} posti' }, overbook: 'Aggiungi lo stesso',
    rulesTitle: 'Regole', title: 'Prenotazioni', onNow: 'Accettiamo', onElse: 'Sospendi', offElse: 'Attiva', offNow: 'Sospese', taking: 'Prenotazioni nell’app', seatsWord: { one: 'posto', other: 'posti' },
    stay: 'Un tavolo per', maxParty: 'Gruppo più grande', lead: 'Con anticipo di', leadNone: 'fino all’ultimo', auto: 'Entrano da sole fino a', autoNone: 'chiedi sempre', slot: 'Un orario ogni', slotText: 'ogni {count} min',
    hours: 'Quando si può prenotare', asVenue: 'Se è aperto', own: 'Altri orari', saveRules: 'Salva', rulesSaved: 'Salvate', over: { one: '{count} prenotazione non entra nei nuovi posti. Resta com’era.', other: '{count} prenotazioni non entrano nei nuovi posti. Restano com’erano.' },
    onlyOwner: 'Le regole le cambia il titolare.', plans: 'Vedi i piani', unsaved: 'Prima salva o annulla le modifiche', drop: 'Lascia perdere',
  },
});
