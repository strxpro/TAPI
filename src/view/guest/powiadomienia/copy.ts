import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    inbox: 'Powiadomienia', readAll: 'Oznacz jako przeczytane', topics: 'Co ma przychodzić', noOlder: 'Starsze się nie wczytały.',
    unread: 'Nieprzeczytane', failed: 'Powiadomienia się nie wczytały.', stranger: 'Tu przychodzą odpowiedzi lokali i wieści od znajomych.',
    refused: 'Tego miejsca nie możesz otworzyć na tym koncie', foreign: 'To już nigdzie nie prowadzi',
    askTitle: 'Damy znać',
    askText: 'Napiszemy, gdy lokal odpowie, kilka godzin przed wizytą i gdy odezwą się znajomi.',
    fromFirm: 'Z Twojej firmy',
    newOnes: { one: '{count} nowa', few: '{count} nowe', many: '{count} nowych' },
  },
  en: {
    inbox: 'Notifications', readAll: 'Mark all as read', topics: 'What should arrive', noOlder: 'The older ones did not load.',
    unread: 'Unread', failed: 'Your notifications did not load.', stranger: 'Answers from venues and news from friends land here.',
    refused: 'This account cannot open that place', foreign: 'This no longer leads anywhere',
    askTitle: 'We’ll tell you',
    askText: 'We write when a venue answers, a few hours before your visit and when friends speak up.',
    fromFirm: 'From your business',
    newOnes: { one: '{count} new', other: '{count} new' },
  },
  it: {
    inbox: 'Notifiche', readAll: 'Segna come letti', topics: 'Cosa deve arrivare', noOlder: 'I precedenti non si sono caricati.',
    unread: 'Da leggere', failed: 'Le notifiche non si sono caricate.', stranger: 'Qui arrivano le risposte dei locali e le novità degli amici.',
    refused: 'Con questo account non puoi aprire quel posto', foreign: 'Non porta più da nessuna parte',
    askTitle: 'Ti avvisiamo',
    askText: 'Scriviamo quando il locale risponde, qualche ora prima della visita e quando gli amici si fanno sentire.',
    fromFirm: 'Dalla tua attività',
    newOnes: { one: '{count} nuova', other: '{count} nuove' },
  },
});
