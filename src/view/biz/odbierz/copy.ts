import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    recent: 'Ostatnio wydane', more: 'Pokaż więcej', first: 'Pierwsza wizyta', returns: 'Wraca {count}. raz', crew: { one: 'Policz: {count} osoba', few: 'Policz: {count} osoby', many: 'Policz: {count} osób' }, holdCrew: { one: 'Jest {count}. Przytrzymaj, żeby wydać', few: 'Są {count}. Przytrzymaj, żeby wydać', many: 'Jest {count}. Przytrzymaj, żeby wydać' }, startsAt: 'Zacznie działać {at}',
    scan: 'Skanuj', type: 'Wpisz kod', title: 'Odbierz nagrodę', how: 'Skan albo kod', byScan: 'Skanuj kupon', ask: 'Poproś gościa o pokazanie kuponu w aplikacji. Kamera odczyta go sama.', typeHint: 'Sześć znaków spod kodu na telefonie gościa.', scanHint: 'Pokaż kod z telefonu gościa', scanWrong: 'To nie jest kupon TAPI',
    camera: 'Włącz aparat', settings: 'Ustawienia', code: 'Kod kuponu, wpisane {count} z 6', erase: 'Usuń ostatni znak', checking: 'Sprawdzam', key: 'Znak {key}',
    give: 'Wydaj', left: 'jeszcze {time}', off: '{count}% mniej', hold: 'Przytrzymaj, żeby wydać', holdLabel: 'Kupon wykorzystany: {title}, {guest}',
    done: 'Nagroda odebrana', next: 'Następny', ready: 'Gotowe', today: { one: '{count} kupon dziś', few: '{count} kupony dziś', many: '{count} kuponów dziś' },
    over: 'Czas minął', usedAt: 'Już wykorzystany {at}', expiredAt: 'Ważny był do {at}', unknown: 'Nie ma takiego kuponu', other_venue: 'To kupon do innego lokalu', cancelled: 'Gość oddał ten kupon', not_now: 'Ten kupon działa w inne dni albo godziny',
    dontKnow: 'Nie wiemy', noNet: 'Brak internetu. Kupon nie został ruszony.', slow: 'Serwer nie odpowiada', notSure: 'Nie wiemy, czy przeszło. Przytrzymaj jeszcze raz, drugi raz się nie policzy.', again: 'Sprawdź jeszcze raz',
    stop: 'Chwila', until: 'Za dużo prób. Następna o {time}.', admin: 'Kupony wydaje zespół lokalu', notActive: 'Najpierw sprawdzimy lokal', seeWhy: 'Co się dzieje', notCoupon: 'To nie jest kod kuponu',
  },
  en: {
    recent: 'Given lately', more: 'Show more', first: 'First visit', returns: 'Visit no. {count}', crew: { one: 'Count: {count} person', other: 'Count: {count} people' }, holdCrew: { one: '{count} here. Hold to give', other: 'All {count} here. Hold to give' }, startsAt: 'It starts working {at}',
    scan: 'Scan', type: 'Type the code', title: 'Redeem a reward', how: 'Scan or code', byScan: 'Scan a coupon', ask: 'Ask the guest to show the coupon in the app. The camera reads it by itself.', typeHint: 'The six signs under the code on the guest’s phone.', scanHint: 'Point at the code on the guest’s phone', scanWrong: 'This is not a TAPI coupon',
    camera: 'Allow the camera', settings: 'Settings', code: 'Coupon code, {count} of 6 typed', erase: 'Erase the last one', checking: 'Checking', key: 'Character {key}',
    give: 'Hand over', left: '{time} left', off: '{count}% off', hold: 'Hold to hand over', holdLabel: 'Coupon used: {title}, {guest}',
    done: 'Reward handed over', next: 'Next', ready: 'Done', today: { one: '{count} coupon today', other: '{count} coupons today' },
    over: 'Time is up', usedAt: 'Already used {at}', expiredAt: 'It was valid until {at}', unknown: 'There is no such coupon', other_venue: 'A coupon for another venue', cancelled: 'The guest gave this coupon back', not_now: 'This coupon works on other days or hours',
    dontKnow: 'No answer', noNet: 'No internet. The coupon was not touched.', slow: 'The server is not answering', notSure: 'We cannot tell if it went through. Hold once more, it will not count twice.', again: 'Check again',
    stop: 'Wait', until: 'Too many tries. The next one at {time}.', admin: 'The venue’s team hands coupons over', notActive: 'We check the venue first', seeWhy: 'See where it is', notCoupon: 'This is not a coupon code',
  },
  it: {
    recent: 'Consegnati di recente', more: 'Mostra altri', first: 'Prima visita', returns: 'Visita n. {count}', crew: { one: 'Conta: {count} persona', other: 'Conta: {count} persone' }, holdCrew: { one: '{count} qui. Tieni premuto per consegnare', other: 'Sono in {count}. Tieni premuto per consegnare' }, startsAt: 'Vale da {at}',
    scan: 'Scansiona', type: 'Scrivi il codice', title: 'Riscatta il premio', how: 'Scansione o codice', byScan: 'Scansiona il coupon', ask: 'Chiedi all’ospite di mostrare il coupon nell’app. La fotocamera lo legge da sola.', typeHint: 'I sei caratteri sotto il codice sul telefono dell’ospite.', scanHint: 'Inquadra il codice sul telefono dell’ospite', scanWrong: 'Questo non è un coupon TAPI',
    camera: 'Attiva la fotocamera', settings: 'Impostazioni', code: 'Codice coupon, {count} di 6', erase: 'Cancella l’ultimo', checking: 'Controllo', key: 'Carattere {key}',
    give: 'Consegna', left: 'ancora {time}', off: '{count}% in meno', hold: 'Tieni premuto per consegnare', holdLabel: 'Coupon usato: {title}, {guest}',
    done: 'Premio consegnato', next: 'Avanti', ready: 'Fatto', today: { one: '{count} coupon oggi', other: '{count} coupon oggi' },
    over: 'Tempo scaduto', usedAt: 'Già usato {at}', expiredAt: 'Valeva fino a {at}', unknown: 'Questo coupon non esiste', other_venue: 'È un coupon di un altro locale', cancelled: 'L’ospite ha restituito il coupon', not_now: 'Questo coupon vale in altri giorni o orari',
    dontKnow: 'Non si sa', noNet: 'Niente internet. Il coupon non è stato toccato.', slow: 'Il server non risponde', notSure: 'Non sappiamo se è andato. Tieni premuto ancora, non conta due volte.', again: 'Controlla di nuovo',
    stop: 'Un attimo', until: 'Troppi tentativi. Il prossimo alle {time}.', admin: 'I coupon li consegna il team del locale', notActive: 'Prima controlliamo il locale', seeWhy: 'A che punto è', notCoupon: 'Questo non è un codice coupon',
  },
});
