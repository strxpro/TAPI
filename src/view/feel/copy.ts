import { defineCopy } from '../i18n/core';

/** What to say when the microphone or a recording says no. */
export const copy = defineCopy({
  pl: {
    denied: 'Żeby nagrać głosówkę, pozwól TAPI na mikrofon.',
    blocked: 'Mikrofon jest wyłączony dla TAPI. Włączysz go w ustawieniach telefonu.',
    blockedHere: 'Przeglądarka blokuje mikrofon. Zmienisz to w ustawieniach tej strony.',
    unavailable: 'Tu nie da się nagrać głosu. Napisz wiadomość.',
    failed: 'Mikrofon nie odpowiada. Jeśli trwa rozmowa telefoniczna, spróbuj po niej.',
    short: 'Za krótko, nic się nie nagrało.',
    interrupted: 'Nagrywanie przerwane. To, co już nagrane, zostało.',
    silent: 'Nie da się teraz odtworzyć tego nagrania.',
  },
  en: {
    denied: 'To record a voice message, let TAPI use the microphone.',
    blocked: 'The microphone is off for TAPI. You can turn it on in your phone’s settings.',
    blockedHere: 'Your browser is blocking the microphone. You can change that in this site’s settings.',
    unavailable: 'You can’t record your voice here. Type a message instead.',
    failed: 'The microphone isn’t responding. If you’re on a call, try again after it.',
    short: 'Too short, nothing was recorded.',
    interrupted: 'Recording was cut off. What you’d already said is still here.',
    silent: 'This recording can’t be played right now.',
  },
  it: {
    denied: 'Per registrare un vocale, consenti a TAPI di usare il microfono.',
    blocked: 'Il microfono è disattivato per TAPI. Puoi attivarlo nelle impostazioni del telefono.',
    blockedHere: 'Il browser blocca il microfono. Puoi cambiarlo nelle impostazioni di questo sito.',
    unavailable: 'Qui non si può registrare la voce. Scrivi un messaggio.',
    failed: 'Il microfono non risponde. Se sei al telefono, riprova dopo la chiamata.',
    short: 'Troppo corto, non è stato registrato nulla.',
    interrupted: 'Registrazione interrotta. Quello che hai già detto è rimasto.',
    silent: 'Ora non si può riprodurre questo vocale.',
  },
});
