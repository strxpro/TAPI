import { defineCopy } from '../i18n/core';

/** Words around the documents; the documents themselves are in the files next door. */
export const copy = defineCopy({
  pl: {
    terms: 'Regulamin', privacy: 'Prywatność', biz: 'Dla lokali',
    inShort: 'Najważniejsze', draft: 'To wersja robocza. Czeka na dane firmy i prawnika.', polishOnly: 'Ten dokument istnieje tylko po polsku.',
    copy: 'Kopiuj', send: 'Wyślij', copied: 'Skopiowane', notCopied: 'Nie udało się skopiować. Wyślij dokument jako plik.', notSent: 'Nie udało się. Skopiuj tekst.',
  },
  en: {
    terms: 'Terms', privacy: 'Privacy', biz: 'For venues',
    inShort: 'In short', draft: 'This is a draft. It is waiting for the company details and a lawyer.', polishOnly: 'This document exists in Polish only.',
    copy: 'Copy', send: 'Share', copied: 'Copied', notCopied: 'That did not copy. Share it as a file.', notSent: 'That did not work. Copy the text instead.',
  },
  it: {
    terms: 'Termini', privacy: 'Privacy', biz: 'Per i locali',
    inShort: 'In breve', draft: 'È una bozza. Mancano i dati dell’azienda e il parere di un avvocato.', polishOnly: 'Questo documento esiste solo in polacco.',
    copy: 'Copia', send: 'Invia', copied: 'Copiato', notCopied: 'Non è stato copiato. Invialo come file.', notSent: 'Non è andata. Copia il testo.',
  },
});
