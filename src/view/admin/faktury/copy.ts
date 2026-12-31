import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    title: 'Faktury', waits: 'zł do zapłaty', none: 'Wszystko opłacone', noneText: 'Gdy lokal zamówi plan, stojak albo naklejki, kwota stanie tutaj.', count: { one: '{count} przelew', few: '{count} przelewy', many: '{count} przelewów' },
    plans: 'Zamówione plany', orders: 'Stojaki i naklejki', ends: 'Opłacone do', plan: '{plan}, {period}', month: 'miesiąc', year: 'rok', since: 'od {when}', stays: 'czas na następną fakturę', leaves: 'nie przedłuża',
    stand: { one: '{count} stojak', few: '{count} stojaki', many: '{count} stojaków' }, stickers: { one: '{count} naklejka', few: '{count} naklejki', many: '{count} naklejek' }, log: 'Co już zapłacone', logText: 'W dzienniku, przy każdym lokalu',
  },
  en: {
    title: 'Invoices', waits: 'zł to be paid', none: 'Everything is paid', noneText: 'When a venue orders a plan, a stand or stickers, the sum shows up here.', count: { one: '{count} transfer', other: '{count} transfers' },
    plans: 'Plans ordered', orders: 'Stands and stickers', ends: 'Paid until', plan: '{plan}, {period}', month: 'a month', year: 'a year', since: 'since {when}', stays: 'time for the next invoice', leaves: 'will not renew',
    stand: { one: '{count} stand', other: '{count} stands' }, stickers: { one: '{count} sticker', other: '{count} stickers' }, log: 'What has been paid', logText: 'In the log, venue by venue',
  },
  it: {
    title: 'Fatture', waits: 'zł da pagare', none: 'Tutto pagato', noneText: 'Quando un locale ordina un piano, un espositore o adesivi, la somma compare qui.', count: { one: '{count} bonifico', other: '{count} bonifici' },
    plans: 'Piani ordinati', orders: 'Espositori e adesivi', ends: 'Pagato fino al', plan: '{plan}, {period}', month: 'un mese', year: 'un anno', since: 'da {when}', stays: 'è ora della prossima fattura', leaves: 'non rinnova',
    stand: { one: '{count} espositore', other: '{count} espositori' }, stickers: { one: '{count} adesivo', other: '{count} adesivi' }, log: 'Cosa è già pagato', logText: 'Nel registro, locale per locale',
  },
});
