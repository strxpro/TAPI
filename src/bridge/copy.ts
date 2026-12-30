/** The few words said outside the view: by the scanner, by the phone's settings, when nothing loads. */
import type { Locale, Topic } from './protocol';

interface Copy {
  scanTitle: string;
  scanHint: string;
  wrongCode: string;
  torch: string;
  typeCode: string;
  close: string;
  noCamera: string;
  noCameraWhy: string;
  openSettings: string;
  allowCamera: string;
  cameraFailed: string;
  brokenTitle: string;
  brokenText: string;
  retry: string;
  topics: Record<Topic, string>;
  /** The Android channel for messages that arrive without a sound. */
  quietTopic: string;
}

export const COPY: Record<Locale, Copy> = {
  pl: {
    scanTitle: 'Zeskanuj kod',
    scanHint: 'Skieruj aparat na kod QR.',
    wrongCode: 'To nie jest kod TAPI',
    torch: 'Latarka',
    typeCode: 'Wpisz kod',
    close: 'Zamknij',
    noCamera: 'Aparat jest wyłączony dla TAPI',
    noCameraWhy: 'Włącz go w ustawieniach telefonu albo wpisz kod ręcznie.',
    openSettings: 'Otwórz ustawienia',
    allowCamera: 'Włącz aparat',
    cameraFailed: 'Aparat nie odpowiada. Wpisz kod ręcznie.',
    brokenTitle: 'Coś się zacięło',
    brokenText: 'Aplikacja nie mogła się otworzyć. Spróbuj jeszcze raz.',
    retry: 'Spróbuj ponownie',
    topics: { bookings: 'Rezerwacje', points: 'Punkty i kupony', social: 'Znajomi' },
    quietTopic: 'Rozmowy po cichu',
  },
  en: {
    scanTitle: 'Scan the code',
    scanHint: 'Point the camera at the QR code.',
    wrongCode: 'That’s not a TAPI code',
    torch: 'Torch',
    typeCode: 'Type the code',
    close: 'Close',
    noCamera: 'The camera is off for TAPI',
    noCameraWhy: 'Turn it on in your phone’s settings or type the code instead.',
    openSettings: 'Open settings',
    allowCamera: 'Turn on the camera',
    cameraFailed: 'The camera isn’t responding. Type the code instead.',
    brokenTitle: 'Something got stuck',
    brokenText: 'The app couldn’t open. Please try again.',
    retry: 'Try again',
    topics: { bookings: 'Bookings', points: 'Points and coupons', social: 'Friends' },
    quietTopic: 'Chats without a sound',
  },
  it: {
    scanTitle: 'Inquadra il codice',
    scanHint: 'Punta la fotocamera sul codice QR.',
    wrongCode: 'Non è un codice TAPI',
    torch: 'Torcia',
    typeCode: 'Scrivi il codice',
    close: 'Chiudi',
    noCamera: 'La fotocamera è disattivata per TAPI',
    noCameraWhy: 'Attivala nelle impostazioni del telefono oppure scrivi il codice.',
    openSettings: 'Apri impostazioni',
    allowCamera: 'Attiva la fotocamera',
    cameraFailed: 'La fotocamera non risponde. Scrivi il codice.',
    brokenTitle: 'Qualcosa si è bloccato',
    brokenText: 'L’app non si è aperta. Riprova.',
    retry: 'Riprova',
    topics: { bookings: 'Prenotazioni', points: 'Punti e coupon', social: 'Amici' },
    quietTopic: 'Chat senza suono',
  },
};
