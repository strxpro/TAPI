import { defineCopy } from '../../i18n/core';
import { HANDLE } from '../../config/business';

export const copy = defineCopy({
  pl: {
    profile: 'Twój profil', face1: 'Zdjęcie albo awatar', camera: 'Zrób zdjęcie', library: 'Wybierz zdjęcie', draw: 'Stwórz awatar', redraw: 'Zmień awatar', noPhoto: 'Usuń zdjęcie', noFace: 'Usuń awatar', since: 'Z nami od {date}',
    shown: 'Widzą inni', name: 'Imię', about: 'O mnie', aboutHint: 'Jedno lub dwa zdania. Czytają je znajomi.',
    handle: 'Nick', handleHint: 'Kto go zna, może Cię zaprosić.', handleFree: `Wolny. Następna zmiana za ${HANDLE.changeDays} dni.`, handleTaken: 'Ten nick jest zajęty', handleFormat: `Od ${HANDLE.min} do ${HANDLE.max} znaków: małe litery, cyfry, kropka albo podkreślnik`, handleSoon: `Nick można zmienić raz na ${HANDLE.changeDays} dni.`, handleSet: 'Ustaw ten nick', handleDrop: 'Usuń nick',
    seen: 'Tak widzą Cię inni', friends: 'Znajomi', others: 'Wszyscy', othersText: 'Tyle widać przy opinii i wspólnym planie.', placesKnown: { one: '{count} miejsce', few: '{count} miejsca', many: '{count} miejsc' }, wholePage: 'Zobacz całą stronę',
    private: 'Widzisz tylko Ty', surname: 'Nazwisko', birthday: 'Data urodzenia', bornHint: 'W urodziny złożymy Ci życzenia.', bornYear: 'Mamy rok {year}. Dodaj dzień, a złożymy Ci życzenia.', bornBad: 'Sprawdź datę', bornYoung: 'TAPI jest od 16 lat', phone: 'Telefon', phoneHint: 'Lokal dostaje go tylko razem z rezerwacją.', phoneBad: 'Sprawdź numer', email: 'E-mail',
    more: 'Co jeszcze o Tobie', town: 'Miejscowość', likes: 'Co lubisz', likesPick: 'Wybierz, a Odkrywaj ułoży się pod Ciebie', heard: 'Skąd o nas wiesz', with: 'Z kim wychodzisz', home: 'Gdzie mieszkasz', heardPick: 'Powiedz jednym dotknięciem',

    title: 'Twój awatar', leave: 'Wróć', random: 'Wylosuj', undo: 'Cofnij', done: 'Gotowe', saved: 'Zapisane', kept: 'Awatar jeszcze nie jest zapisany. Poczeka tu na Ciebie.',
    parts: 'Część awatara', one: '{name}, {n} z {of}', none: '{name}: bez', underScarf: 'Pod chustą nie widać kolczyków.',
    face: 'Twarz', hairs: 'Włosy', eyesTab: 'Oczy', noseTab: 'Nos', mouthTab: 'Usta', beardTab: 'Zarost', glassesTab: 'Okulary', hats: 'Czapki', ears: 'Kolczyki', clothes: 'Ubranie', back: 'Tło',
    skin: 'Skóra', shape: 'Kształt', hair: 'Fryzura', hairColour: 'Kolor włosów', eyes: 'Oczy', brows: 'Brwi', nose: 'Nos', mouth: 'Usta', beard: 'Zarost', marks: 'Piegi i znaki', glasses: 'Okulary', hat: 'Czapka', hatColour: 'Kolor', earrings: 'Kolczyki', wear: 'Ubranie', wearColour: 'Kolor ubrania', ground: 'Tło',
  },
  en: {
    profile: 'Your profile', face1: 'Photo or avatar', camera: 'Take a photo', library: 'Choose a photo', draw: 'Make an avatar', redraw: 'Change avatar', noPhoto: 'Remove photo', noFace: 'Remove avatar', since: 'With us since {date}',
    shown: 'Others can see', name: 'First name', about: 'About me', aboutHint: 'A sentence or two. Your friends read it.',
    handle: 'Nickname', handleHint: 'Anyone who knows it can invite you.', handleFree: `Available. Next change in ${HANDLE.changeDays} days.`, handleTaken: 'This nickname is taken', handleFormat: `${HANDLE.min} to ${HANDLE.max} characters: small letters, digits, a dot or an underscore`, handleSoon: `You can change your nickname once every ${HANDLE.changeDays} days.`, handleSet: 'Use this nickname', handleDrop: 'Remove nickname',
    seen: 'How others see you', friends: 'Friends', others: 'Everyone', othersText: 'That’s all they see next to a review or a shared plan.', placesKnown: { one: '{count} place', other: '{count} places' }, wholePage: 'See the whole page',
    private: 'Only you can see', surname: 'Last name', birthday: 'Date of birth', bornHint: 'We’ll wish you a happy birthday.', bornYear: 'We have the year, {year}. Add the day and we’ll wish you a happy birthday.', bornBad: 'Check the date', bornYoung: 'TAPI is for people aged 16 and over', phone: 'Phone', phoneHint: 'A venue only gets it with a booking.', phoneBad: 'Check the number', email: 'Email',
    more: 'More about you', town: 'Town', likes: 'What you like', likesPick: 'Choose, and Discover arranges itself for you', heard: 'How you found us', with: 'Who you go out with', home: 'Where you live', heardPick: 'One tap is enough',

    title: 'Your avatar', leave: 'Back', random: 'Surprise me', undo: 'Undo', done: 'Done', saved: 'Saved', kept: 'Your avatar isn’t saved yet. It’ll be waiting here.',
    parts: 'Part of the avatar', one: '{name}, {n} of {of}', none: '{name}: none', underScarf: 'Earrings don’t show under a headscarf.',
    face: 'Face', hairs: 'Hair', eyesTab: 'Eyes', noseTab: 'Nose', mouthTab: 'Mouth', beardTab: 'Beard', glassesTab: 'Glasses', hats: 'Hats', ears: 'Earrings', clothes: 'Clothes', back: 'Background',
    skin: 'Skin', shape: 'Shape', hair: 'Hairstyle', hairColour: 'Hair colour', eyes: 'Eyes', brows: 'Eyebrows', nose: 'Nose', mouth: 'Mouth', beard: 'Beard', marks: 'Freckles and marks', glasses: 'Glasses', hat: 'Hat', hatColour: 'Colour', earrings: 'Earrings', wear: 'Clothes', wearColour: 'Clothes colour', ground: 'Background',
  },
  it: {
    profile: 'Il tuo profilo', face1: 'Foto o avatar', camera: 'Scatta una foto', library: 'Scegli una foto', draw: 'Crea un avatar', redraw: 'Cambia avatar', noPhoto: 'Togli la foto', noFace: 'Togli l’avatar', since: 'Con noi dal {date}',
    shown: 'Lo vedono gli altri', name: 'Nome', about: 'Su di me', aboutHint: 'Una o due frasi. Le leggono gli amici.',
    handle: 'Nickname', handleHint: 'Chi lo conosce può invitarti.', handleFree: `Libero. Prossimo cambio tra ${HANDLE.changeDays} giorni.`, handleTaken: 'Questo nickname è già preso', handleFormat: `Da ${HANDLE.min} a ${HANDLE.max} caratteri: lettere minuscole, cifre, punto o trattino basso`, handleSoon: `Il nickname si cambia una volta ogni ${HANDLE.changeDays} giorni.`, handleSet: 'Usa questo nickname', handleDrop: 'Togli il nickname',
    seen: 'Come ti vedono gli altri', friends: 'Amici', others: 'Tutti', othersText: 'Si vede solo questo accanto a una recensione o a un piano condiviso.', placesKnown: { one: '{count} posto', other: '{count} posti' }, wholePage: 'Guarda la pagina intera',
    private: 'Lo vedi solo tu', surname: 'Cognome', birthday: 'Data di nascita', bornHint: 'Ti faremo gli auguri.', bornYear: 'Sappiamo l’anno, {year}. Aggiungi il giorno e ti faremo gli auguri.', bornBad: 'Controlla la data', bornYoung: 'TAPI è dai 16 anni in su', phone: 'Telefono', phoneHint: 'Il locale lo riceve solo con una prenotazione.', phoneBad: 'Controlla il numero', email: 'E-mail',
    more: 'Altro su di te', town: 'Località', likes: 'Cosa ti piace', likesPick: 'Scegli, e Scopri si sistema per te', heard: 'Come ci hai trovato', with: 'Con chi esci', home: 'Dove vivi', heardPick: 'Basta un tocco',

    title: 'Il tuo avatar', leave: 'Indietro', random: 'A caso', undo: 'Annulla', done: 'Fatto', saved: 'Salvato', kept: 'L’avatar non è ancora salvato. Ti aspetta qui.',
    parts: 'Parte dell’avatar', one: '{name}, {n} di {of}', none: '{name}: senza', underScarf: 'Sotto il velo gli orecchini non si vedono.',
    face: 'Viso', hairs: 'Capelli', eyesTab: 'Occhi', noseTab: 'Naso', mouthTab: 'Bocca', beardTab: 'Barba', glassesTab: 'Occhiali', hats: 'Cappelli', ears: 'Orecchini', clothes: 'Vestiti', back: 'Sfondo',
    skin: 'Pelle', shape: 'Forma', hair: 'Pettinatura', hairColour: 'Colore dei capelli', eyes: 'Occhi', brows: 'Sopracciglia', nose: 'Naso', mouth: 'Bocca', beard: 'Barba', marks: 'Lentiggini e segni', glasses: 'Occhiali', hat: 'Cappello', hatColour: 'Colore', earrings: 'Orecchini', wear: 'Vestiti', wearColour: 'Colore dei vestiti', ground: 'Sfondo',
  },
});
