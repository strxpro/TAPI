import { defineCopy } from '../../i18n/core';

/** The words of „Profil” and of what is changed from it: the logo, the photos in their window, the colour, the data for guests. */
export const profil = defineCopy({
  pl: {
    title: 'Profil', change: 'Zmień lokal', visible: 'Widać cię w TAPI', logoAdd: 'Dodaj logo', logoChange: 'Zmień logo', all: 'Wszystkie', firm: 'Firma', foot: 'TAPI dla firm, wersja {version}',
    menuOf: { one: 'danie w menu', few: 'dania w menu', many: 'dań w menu' }, openTo: 'tak długo otwarte', openFrom: 'o tej otwieracie', hours: 'Godziny', hoursAdd: 'Ustaw godziny',
    rewards: { one: 'nagroda działa', few: 'nagrody działają', many: 'nagród działa' }, rewardsTitle: 'Nagrody', friends: 'Polecane', stars: { one: '{count} gwiazdka', few: '{count} gwiazdki', many: '{count} gwiazdek' },
    standsSub: 'Kod do druku, stojak, naklejki', trialTo: 'próba do {date}', people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' }, settings: 'Ustawienia', settingsSub: 'Powiadomienia, bezpieczeństwo, pomoc',
    invite: 'Poleć TAPI innemu lokalowi', inviteSub: 'Każdy nowy lokal ma 30 dni PRO za 0 zł', inviteText: 'Mamy swój lokal w TAPI: goście stukają telefonem w stojak i wracają po nagrody. Zobacz, czy to też dla was.',
    // the logo
    logo: 'Logo', logoEmpty: 'Wgraj znak lokalu', logoText: 'Teraz stoi tu pierwsza litera. Logo zobaczą na mapie, na wizytówce i w rezerwacji.', pickLogo: 'Wybierz obraz', another: 'Inny obraz', use: 'Ustaw to logo', logoGone: 'Logo zdjęte', logoDone: 'Nowe logo już widać', drop: 'Zdejmij logo',
    drag: 'Przesuń palcem, przybliż dwoma', onMap: 'Na mapie', onList: 'Na liście', onPhoto: 'Na zdjęciu', closer: 'Przybliżenie',
    // one photo in its window
    ofMax: { one: 'zdjęcie z {max}', few: 'zdjęcia z {max}', many: 'zdjęć z {max}' }, look: 'Kadr w oknie', lookHow: 'Przesuń zdjęcie palcem', cut: 'Rzecz przed oknem', cutText: 'Obraz bez tła (PNG) wyjdzie z ramy.', cutAdd: 'Dodaj', cutGone: 'Zdejmij', cutBad: 'Ten obraz ma tło. Wybierz PNG bez tła.', looks: 'Ustaw kadr', keep: 'Gotowe',
    // the card
    hue: 'Kolor lokalu', hueText: 'Przesuń palcem. Cały ekran gości będzie w tym kolorze.', huePhoto: 'Jak na zdjęciu', wordsPart: 'Słowa', dataPart: 'Dane', email: 'E-mail lokalu', emailPublic: 'Goście widzą e-mail', emailBad: 'W tym adresie coś się nie zgadza', traits: 'Co tu macie', traitsUp: 'Do {max}', invoicePart: 'Dane do faktury', invoiceSub: 'Firma, NIP, adres, e-mail',
  },
  en: {
    title: 'Profile', change: 'Change venue', visible: 'You are on TAPI', logoAdd: 'Add a logo', logoChange: 'Change the logo', all: 'All', firm: 'Business', foot: 'TAPI for business, version {version}',
    menuOf: { one: 'dish on the menu', other: 'dishes on the menu' }, openTo: 'open until', openFrom: 'you open at', hours: 'Hours', hoursAdd: 'Set your hours',
    rewards: { one: 'reward running', other: 'rewards running' }, rewardsTitle: 'Rewards', friends: 'You recommend', stars: { one: '{count} star', other: '{count} stars' },
    standsSub: 'Code to print, stand, stickers', trialTo: 'trial until {date}', people: { one: '{count} person', other: '{count} people' }, settings: 'Settings', settingsSub: 'Notifications, security, help',
    invite: 'Tell another venue about TAPI', inviteSub: 'Every new venue gets 30 days of PRO for 0 zł', inviteText: 'Our place is on TAPI: guests tap the stand with a phone and come back for rewards. See if it suits you too.',
    logo: 'Logo', logoEmpty: 'Upload your sign', logoText: 'The first letter stands here now. Guests will see the logo on the map, on your card and in bookings.', pickLogo: 'Choose a picture', another: 'Another picture', use: 'Use this logo', logoGone: 'Logo removed', logoDone: 'The new logo is live', drop: 'Remove the logo',
    drag: 'Move it with a finger, zoom with two', onMap: 'On the map', onList: 'In a list', onPhoto: 'On a photo', closer: 'Zoom',
    ofMax: { one: 'photo of {max}', other: 'photos of {max}' }, look: 'Photo in the window', lookHow: 'Move the photo with a finger', cut: 'A thing in front of the window', cutText: 'A picture without a background (PNG) steps out of the frame.', cutAdd: 'Add', cutGone: 'Remove', cutBad: 'This picture has a background. Choose a PNG without one.', looks: 'Set the frame', keep: 'Done',
    hue: 'Your colour', hueText: 'Slide your finger. The guest’s whole screen takes this colour.', huePhoto: 'As in the photo', wordsPart: 'Words', dataPart: 'Details', email: 'Venue e-mail', emailPublic: 'Guests can see the e-mail', emailBad: 'Something is off in this address', traits: 'What you offer', traitsUp: 'Up to {max}', invoicePart: 'Invoice details', invoiceSub: 'Company, tax number, address, e-mail',
  },
  it: {
    title: 'Profilo', change: 'Cambia locale', visible: 'Sei su TAPI', logoAdd: 'Aggiungi il logo', logoChange: 'Cambia il logo', all: 'Tutte', firm: 'Attività', foot: 'TAPI per i locali, versione {version}',
    menuOf: { one: 'piatto nel menu', other: 'piatti nel menu' }, openTo: 'aperto fino a', openFrom: 'aprite alle', hours: 'Orari', hoursAdd: 'Imposta gli orari',
    rewards: { one: 'premio attivo', other: 'premi attivi' }, rewardsTitle: 'Premi', friends: 'Consigliati', stars: { one: '{count} stella', other: '{count} stelle' },
    standsSub: 'Codice da stampare, espositore, adesivi', trialTo: 'prova fino al {date}', people: { one: '{count} persona', other: '{count} persone' }, settings: 'Impostazioni', settingsSub: 'Notifiche, sicurezza, aiuto',
    invite: 'Consiglia TAPI a un altro locale', inviteSub: 'Ogni nuovo locale ha 30 giorni di PRO a 0 zł', inviteText: 'Il nostro locale è su TAPI: gli ospiti avvicinano il telefono all’espositore e tornano per i premi. Guarda se fa per voi.',
    logo: 'Logo', logoEmpty: 'Carica il tuo marchio', logoText: 'Adesso c’è la prima lettera. Il logo si vedrà sulla mappa, sulla scheda e nelle prenotazioni.', pickLogo: 'Scegli un’immagine', another: 'Un’altra immagine', use: 'Usa questo logo', logoGone: 'Logo tolto', logoDone: 'Il nuovo logo è online', drop: 'Togli il logo',
    drag: 'Sposta con un dito, ingrandisci con due', onMap: 'Sulla mappa', onList: 'In elenco', onPhoto: 'Su una foto', closer: 'Zoom',
    ofMax: { one: 'foto su {max}', other: 'foto su {max}' }, look: 'La foto nella finestra', lookHow: 'Sposta la foto con un dito', cut: 'Un oggetto davanti alla finestra', cutText: 'Un’immagine senza sfondo (PNG) esce dalla cornice.', cutAdd: 'Aggiungi', cutGone: 'Togli', cutBad: 'Questa immagine ha uno sfondo. Scegli un PNG senza sfondo.', looks: 'Regola l’inquadratura', keep: 'Fatto',
    hue: 'Il tuo colore', hueText: 'Scorri con il dito. Tutta la schermata dell’ospite prende questo colore.', huePhoto: 'Come nella foto', wordsPart: 'Parole', dataPart: 'Dati', email: 'E-mail del locale', emailPublic: 'Gli ospiti vedono l’e-mail', emailBad: 'C’è qualcosa che non va in questo indirizzo', traits: 'Che cosa offrite', traitsUp: 'Fino a {max}', invoicePart: 'Dati per la fattura', invoiceSub: 'Azienda, partita IVA, indirizzo, e-mail',
  },
});
