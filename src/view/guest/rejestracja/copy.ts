import { defineCopy } from '../../i18n/core';

/** What is asked right after a new account, and later from the card in „Profil”. */
export const copy = defineCopy({
  pl: {
    meet: 'Poznajmy się', likesAsk: 'Co lubisz?', likesNone: 'Dotknij, co lubisz', likesTake: { one: 'Biorę {count}', few: 'Biorę {count}', many: 'Biorę {count}' },
    heardAsk: 'Skąd o nas wiesz?', thanks: 'Dzięki, to nam pomaga', notSaying: 'Wolę nie mówić',
    friend: 'Znajomy', friendSay: 'gadał i gadał', instagram: 'Instagram', instagramSay: 'jedno serduszko i już', tiktok: 'TikTok', tiktokSay: 'miało być pięć minut',
    sticker: 'Naklejka', stickerSay: 'mrugnęła przy kasie', venue: 'Obsługa', venueSay: 'szepnęła przy stoliku', other: 'Skądinąd', otherSay: 'przyjechało samo',
  },
  en: {
    meet: 'Getting to know you', likesAsk: 'What do you like?', likesNone: 'Tap what you like', likesTake: { one: 'Take {count}', other: 'Take {count}' },
    heardAsk: 'How did you find us?', thanks: 'Thanks, that helps us', notSaying: 'I’d rather not say',
    friend: 'A friend', friendSay: 'would not shut up', instagram: 'Instagram', instagramSay: 'one heart and that was it', tiktok: 'TikTok', tiktokSay: 'just five minutes, I said',
    sticker: 'A sticker', stickerSay: 'winked at the till', venue: 'The staff', venueSay: 'whispered it at the table', other: 'Elsewhere', otherSay: 'it came by itself',
  },
  it: {
    meet: 'Conosciamoci', likesAsk: 'Che cosa ti piace?', likesNone: 'Tocca ciò che ti piace', likesTake: { one: 'Ne prendo {count}', other: 'Ne prendo {count}' },
    heardAsk: 'Come ci hai trovato?', thanks: 'Grazie, ci aiuta', notSaying: 'Preferisco non dirlo',
    friend: 'Un amico', friendSay: 'non parlava d’altro', instagram: 'Instagram', instagramSay: 'un cuoricino e via', tiktok: 'TikTok', tiktokSay: 'solo cinque minuti, dicevo',
    sticker: 'Un adesivo', stickerSay: 'mi ha strizzato l’occhio alla cassa', venue: 'Il locale', venueSay: 'me l’ha sussurrato al tavolo', other: 'Altrove', otherSay: 'è arrivato da solo',
  },
});
