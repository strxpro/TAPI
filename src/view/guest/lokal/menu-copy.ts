import { defineCopy } from '../../i18n/core';

/** Everything the menu says by itself. The words it shares with the page of the venue stand in `copy.ts`. */
export const menuCopy = defineCopy({
  pl: {
    find: 'Szukaj w menu', closeFind: 'Zamknij szukanie', filters: 'Filtry', sections: 'Działy menu',
    diet_vegetarian: 'Wege', diet_vegan: 'Wegańskie', diet_gluten_free: 'Bez glutenu', diet_spicy: 'Ostre', photo: 'Ze zdjęciem', here: 'Dziś jest',
    upTo: 'do {price}', anyPrice: 'Każda cena', price: 'Do ilu', order: 'Kolejność', card: 'Jak w karcie', cheap: 'Od najtańszych',
    show: { one: 'Pokaż {count} pozycję', few: 'Pokaż {count} pozycje', many: 'Pokaż {count} pozycji' }, none: 'Nic nie pasuje', found: { one: '{count} pozycja', few: '{count} pozycje', many: '{count} pozycji' },
    drop: 'Zdejmij: {name}', clear: 'Wyczyść',
    nothing: 'Nie ma tego w menu', nothingText: 'Spróbuj innego słowa albo zdejmij filtry.', all: 'Pokaż całe menu',
    empty: 'Menu jeszcze tu nie ma', emptyText: 'Lokal go nie podał. Najszybciej powie Ci sam.', toVenue: 'Wróć do lokalu', call: 'Zadzwoń', site: 'Strona',
    drawing: 'Rysunek, bo lokal nie dodał zdjęcia', drawings: 'Rysunki stoją tam, gdzie lokal nie dodał zdjęcia.',
    send: 'Wyślij', toPlan: 'Do planu', inPlan: 'W planie', link: 'Inaczej', failed: 'Nie poszło. Spróbuj jeszcze raz.', sendTo: 'Wyślij: {name}', open: 'Otwórz rozmowę: {name}',
    dishText: '{dish}, {price}. Idziemy?', dishTextFree: '{dish}. Idziemy?', whole: { one: 'Całe menu, {count} pozycja', few: 'Całe menu, {count} pozycje', many: 'Całe menu, {count} pozycji' }, part: { one: 'Wybór z menu, {count} pozycja', few: 'Wybór z menu, {count} pozycje', many: 'Wybór z menu, {count} pozycji' }, partText: 'To tylko część. Całe menu ma strona lokalu.', partCall: 'To tylko część. O resztę zapytaj na miejscu.', wholeSite: 'Całe menu na stronie lokalu', everything: 'Pokaż wszystko, {count}',
  },
  en: {
    find: 'Search the menu', closeFind: 'Close search', filters: 'Filters', sections: 'Sections of the menu',
    diet_vegetarian: 'Veggie', diet_vegan: 'Vegan', diet_gluten_free: 'Gluten free', diet_spicy: 'Spicy', photo: 'With a photo', here: 'On today',
    upTo: 'up to {price}', anyPrice: 'Any price', price: 'Up to', order: 'Order', card: 'As on the menu', cheap: 'Cheapest first',
    show: { one: 'Show {count} item', other: 'Show {count} items' }, none: 'Nothing fits', found: { one: '{count} item', other: '{count} items' },
    drop: 'Remove: {name}', clear: 'Clear',
    nothing: 'Not on the menu', nothingText: 'Try another word or drop the filters.', all: 'Show the whole menu',
    empty: 'No menu here yet', emptyText: 'The venue has not given one. Asking them is quickest.', toVenue: 'Back to the venue', call: 'Call', site: 'Website',
    drawing: 'A drawing: the venue has added no photo', drawings: 'Drawings stand where the venue has added no photo.',
    send: 'Send', toPlan: 'Add to plan', inPlan: 'In your plan', link: 'Another way', failed: 'Not sent. Try again.', sendTo: 'Send to {name}', open: 'Open the chat: {name}',
    dishText: '{dish}, {price}. Shall we go?', dishTextFree: '{dish}. Shall we go?', whole: { one: 'Whole menu, {count} item', other: 'Whole menu, {count} items' }, part: { one: 'Some of the menu, {count} item', other: 'Some of the menu, {count} items' }, partText: 'This is only a part. The whole menu is on the venue’s website.', partCall: 'This is only a part. Ask them about the rest.', wholeSite: 'The whole menu on their website', everything: 'Show all, {count}',
  },
  it: {
    find: 'Cerca nel menu', closeFind: 'Chiudi la ricerca', filters: 'Filtri', sections: 'Sezioni del menu',
    diet_vegetarian: 'Veg', diet_vegan: 'Vegano', diet_gluten_free: 'Senza glutine', diet_spicy: 'Piccante', photo: 'Con foto', here: 'Oggi c’è',
    upTo: 'fino a {price}', anyPrice: 'Ogni prezzo', price: 'Fino a', order: 'Ordine', card: 'Come nel menu', cheap: 'Dal più economico',
    show: { one: 'Mostra {count} voce', other: 'Mostra {count} voci' }, none: 'Niente corrisponde', found: { one: '{count} voce', other: '{count} voci' },
    drop: 'Togli: {name}', clear: 'Azzera',
    nothing: 'Non è nel menu', nothingText: 'Prova un’altra parola o togli i filtri.', all: 'Mostra tutto il menu',
    empty: 'Qui il menu non c’è ancora', emptyText: 'Il locale non l’ha indicato. Fai prima a chiedere a loro.', toVenue: 'Torna al locale', call: 'Chiama', site: 'Sito',
    drawing: 'Un disegno: il locale non ha aggiunto foto', drawings: 'I disegni stanno dove il locale non ha aggiunto foto.',
    send: 'Invia', toPlan: 'Al piano', inPlan: 'Nel piano', link: 'Altro modo', failed: 'Non è partito. Riprova.', sendTo: 'Invia a {name}', open: 'Apri la chat: {name}',
    dishText: '{dish}, {price}. Ci andiamo?', dishTextFree: '{dish}. Ci andiamo?', whole: { one: 'Tutto il menu, {count} voce', other: 'Tutto il menu, {count} voci' }, part: { one: 'Dal menu, {count} voce', other: 'Dal menu, {count} voci' }, partText: 'È solo una parte. Il menu intero è sul sito del locale.', partCall: 'È solo una parte. Per il resto chiedi sul posto.', wholeSite: 'Il menu intero sul sito del locale', everything: 'Mostra tutto, {count}',
  },
});
