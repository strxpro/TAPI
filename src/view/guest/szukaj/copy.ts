import { defineCopy } from '../../i18n/core';

/** The order of the list, as one word on the pill and as a card in the filters. */
export const sorts = defineCopy({
  pl: { smart: 'Polecane', near: 'Najbliżej', rating: 'Najlepiej oceniane', new: 'Nowe w TAPI' },
  en: { smart: 'Recommended', near: 'Nearest', rating: 'Best rated', new: 'New on TAPI' },
  it: { smart: 'Consigliati', near: 'Più vicini', rating: 'I più votati', new: 'Nuovi su TAPI' },
});

export const copy = defineCopy({
  pl: {
    title: 'Szukaj', field: 'Szukaj lokalu, kuchni, wydarzenia', recent: 'Ostatnio szukane', kinds: 'Kategoria', open: 'Otwarte teraz',
    results: { one: '{count} wynik', few: '{count} wyniki', many: '{count} wyników' }, clear: 'Wyczyść', whyOrder: 'Dlaczego taka kolejność?',
    none: 'Nic nie znaleźliśmy', noneText: 'Sprawdź literówkę albo zdejmij filtr.', maybe: 'Za to otwarte', more: 'Pokaż więcej', dish: '{name}, {price}', events: 'Wydarzenia', places: 'Miejsca',
    filters: 'Filtruj i sortuj', all: 'Wszystko', district: 'Dzielnica', wholeCity: 'Cały {city}', sort: 'Sortuj według', price: 'Najwyżej tak drogo', anyPrice: 'Dowolnie', cheap: 'Tanio', middle: 'Średnio',
    openSub: 'Pomiń te, które są teraz zamknięte', booking: 'Rezerwuj online', bookingSub: 'Stolik bez dzwonienia', offer: 'Z ofertą za punkty', offerSub: 'Tam, gdzie coś na Ciebie czeka',
    smartSub: 'Otwarte teraz i pasujące do tego, co lubisz', nearSub: 'Od najkrótszego dystansu od Ciebie', ratingSub: 'Od najwyższej oceny gości', newSub: 'Od tych, które dołączyły ostatnio',
    show: { one: 'Pokaż {count} miejsce', few: 'Pokaż {count} miejsca', many: 'Pokaż {count} miejsc' }, showMore: 'Pokaż miejsca', showNone: 'Nic nie pasuje',
  },
  en: {
    title: 'Search', field: 'Search places, food, events', recent: 'Recent searches', kinds: 'Category', open: 'Open now',
    results: { one: '{count} result', other: '{count} results' }, clear: 'Clear', whyOrder: 'Why this order?',
    none: 'Nothing found', noneText: 'Check the spelling or drop a filter.', maybe: 'Open right now', more: 'Show more', dish: '{name}, {price}', events: 'Events', places: 'Places',
    filters: 'Filter and sort', all: 'All', district: 'District', wholeCity: 'All of {city}', sort: 'Sort by', price: 'No pricier than', anyPrice: 'Any price', cheap: 'Cheap', middle: 'Medium',
    openSub: 'Skip the ones that are closed now', booking: 'Book online', bookingSub: 'A table without a phone call', offer: 'With an offer for points', offerSub: 'Where something waits for you',
    smartSub: 'Open now and close to what you like', nearSub: 'From the shortest way from you', ratingSub: 'From the highest rating of guests', newSub: 'From the ones that joined last',
    show: { one: 'Show {count} place', other: 'Show {count} places' }, showMore: 'Show places', showNone: 'Nothing fits',
  },
  it: {
    title: 'Cerca', field: 'Cerca locali, piatti, eventi', recent: 'Ricerche recenti', kinds: 'Categoria', open: 'Aperti ora',
    results: { one: '{count} risultato', other: '{count} risultati' }, clear: 'Cancella', whyOrder: 'Perché questo ordine?',
    none: 'Nessun risultato', noneText: 'Controlla se c’è un errore o togli un filtro.', maybe: 'Aperti adesso', more: 'Mostra altri', dish: '{name}, {price}', events: 'Eventi', places: 'Locali',
    filters: 'Filtra e ordina', all: 'Tutto', district: 'Quartiere', wholeCity: 'Tutta {city}', sort: 'Ordina per', price: 'Non più caro di', anyPrice: 'Qualsiasi', cheap: 'Economico', middle: 'Medio',
    openSub: 'Salta quelli chiusi in questo momento', booking: 'Prenota online', bookingSub: 'Un tavolo senza telefonare', offer: 'Con un’offerta a punti', offerSub: 'Dove qualcosa ti aspetta',
    smartSub: 'Aperti ora e vicini ai tuoi gusti', nearSub: 'Dal più vicino a te', ratingSub: 'Dal voto più alto degli ospiti', newSub: 'Dagli ultimi arrivati',
    show: { one: 'Mostra {count} locale', other: 'Mostra {count} locali' }, showMore: 'Mostra i locali', showNone: 'Nessuna corrispondenza',
  },
});
