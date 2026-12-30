import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    scan: 'Skanuj', type: 'Wpisz kod', title: 'Kupon gościa', scanHint: 'Pokaż kod z telefonu gościa', scanWrong: 'To nie jest kupon TAPI',
    camera: 'Włącz aparat', settings: 'Ustawienia', code: 'Kod kuponu, wpisane {count} z 6', erase: 'Usuń ostatni znak', checking: 'Sprawdzam', key: 'Znak {key}',
    give: 'Wydaj', left: 'jeszcze {time}', off: '{count}% mniej', hold: 'Przytrzymaj', holdLabel: 'Kupon wykorzystany: {title}, {guest}',
    done: 'Wydane', next: 'Następny', today: { one: '{count} kupon dziś', few: '{count} kupony dziś', many: '{count} kuponów dziś' },
    over: 'Czas minął', usedAt: 'Już wykorzystany {at}', expiredAt: 'Ważny był do {at}', unknown: 'Nie ma takiego kuponu', other_venue: 'To kupon do innego lokalu', cancelled: 'Gość oddał ten kupon',
    dontKnow: 'Nie wiemy', noNet: 'Brak internetu. Kupon nadal jest ważny.', slow: 'Serwer milczy. Kupon nadal jest ważny.', again: 'Sprawdź jeszcze raz',
    stop: 'Chwila', until: 'Za dużo prób. Następna o {time}.', admin: 'Kupony wydaje zespół lokalu', notActive: 'Najpierw sprawdzimy lokal', notCoupon: 'To nie jest kod kuponu',
  },
  en: {
    scan: 'Scan', type: 'Type the code', title: 'Guest coupon', scanHint: 'Point at the code on the guest’s phone', scanWrong: 'This is not a TAPI coupon',
    camera: 'Allow the camera', settings: 'Settings', code: 'Coupon code, {count} of 6 typed', erase: 'Erase the last one', checking: 'Checking', key: 'Character {key}',
    give: 'Hand over', left: '{time} left', off: '{count}% off', hold: 'Hold', holdLabel: 'Coupon used: {title}, {guest}',
    done: 'Done', next: 'Next', today: { one: '{count} coupon today', other: '{count} coupons today' },
    over: 'Time is up', usedAt: 'Already used {at}', expiredAt: 'It was valid until {at}', unknown: 'There is no such coupon', other_venue: 'A coupon for another venue', cancelled: 'The guest gave this coupon back',
    dontKnow: 'No answer', noNet: 'No internet. The coupon is still valid.', slow: 'The server is silent. The coupon is still valid.', again: 'Check again',
    stop: 'Wait', until: 'Too many tries. The next one at {time}.', admin: 'The venue’s team hands coupons over', notActive: 'We check the venue first', notCoupon: 'This is not a coupon code',
  },
  it: {
    scan: 'Scansiona', type: 'Scrivi il codice', title: 'Coupon dell’ospite', scanHint: 'Inquadra il codice sul telefono dell’ospite', scanWrong: 'Questo non è un coupon TAPI',
    camera: 'Attiva la fotocamera', settings: 'Impostazioni', code: 'Codice coupon, {count} di 6', erase: 'Cancella l’ultimo', checking: 'Controllo', key: 'Carattere {key}',
    give: 'Consegna', left: 'ancora {time}', off: '{count}% in meno', hold: 'Tieni premuto', holdLabel: 'Coupon usato: {title}, {guest}',
    done: 'Consegnato', next: 'Avanti', today: { one: '{count} coupon oggi', other: '{count} coupon oggi' },
    over: 'Tempo scaduto', usedAt: 'Già usato {at}', expiredAt: 'Valeva fino a {at}', unknown: 'Questo coupon non esiste', other_venue: 'È un coupon di un altro locale', cancelled: 'L’ospite ha restituito il coupon',
    dontKnow: 'Non si sa', noNet: 'Niente internet. Il coupon è ancora valido.', slow: 'Il server tace. Il coupon è ancora valido.', again: 'Controlla di nuovo',
    stop: 'Un attimo', until: 'Troppi tentativi. Il prossimo alle {time}.', admin: 'I coupon li consegna il team del locale', notActive: 'Prima controlliamo il locale', notCoupon: 'Questo non è un codice coupon',
  },
});
