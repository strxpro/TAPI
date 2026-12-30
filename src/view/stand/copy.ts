/** Texts printed on the label (`hint`) and read by a screen reader. */
export const copy = {
  pl: {
    hint: 'Stuknij telefonem albo zeskanuj',
    alt: (venue: string) => `Stojak TAPI z kodem QR lokalu ${venue}`,
    how: 'Przeciągnij, żeby obrócić. Strzałki obracają, Home ustawia przodem.',
  },
  en: {
    hint: 'Tap with your phone or scan',
    alt: (venue: string) => `TAPI stand with the QR code of ${venue}`,
    how: 'Drag to turn it. Arrow keys turn it, Home faces it to you.',
  },
  it: {
    hint: 'Avvicina il telefono o scansiona',
    alt: (venue: string) => `Espositore TAPI con il codice QR di ${venue}`,
    how: 'Trascina per girarlo. Le frecce lo girano, Home lo rimette di fronte.',
  },
} as const;
