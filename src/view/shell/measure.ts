/** From the sheet „Pokaz” to the result: the code of the trial is fetched only when somebody asks for it. */
import { defineCopy, tOf } from '../i18n/core';
import { sheets } from './app';

const copy = defineCopy({
  pl: { runs: 'Sam przechodzę po zakładkach. Dotknij, żeby przerwać.' },
  en: { runs: 'Going through the tabs by myself. Touch to stop.' },
  it: { runs: 'Passo da solo tra le schede. Tocca per fermare.' },
});

export async function measure(): Promise<void> {
  const { trial } = await import('./trial');
  const result = await trial(tOf(copy)('runs'));
  if (result) sheets.open('smooth', result);
}
