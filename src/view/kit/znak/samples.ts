/** The logos of the sample places as the data knows them: a name and the colour of the plate. The drawings are in `loga.ts`. */
import type { Photo } from '../../api/contract';

const PLATES: Readonly<Record<string, string>> = {
  mlask: '#5b0f24', zarko: '#211a17', galgan: '#2a48d4', trzask: '#ff5638', ulep: '#b9492a', hortensja: '#ddd0ff',
  zorzyk: '#3a2a8f', knotek: '#3c1131', siorb: '#ffd23c', wieloryb: '#ffc3ac', kromus: '#1d5b3e', lomot: '#d4ff3f',
  ryby: '#0e6a62', nici: '#e22f5c', bruciapelo: '#0e5638', lume: '#8a1a33', sveglio: '#b4dff7', ondina: '#b8381f',
  sbrodolo: '#c9ec8e', buonora: '#1a2453', fracasso: '#25104a', fruscio: '#f3e7c6', segnalibro: '#ffe9c4', gomiti: '#ffd75a',
};
export const SAMPLE_LOGOS: readonly string[] = Object.keys(PLATES);

/** For the data of the demo: `logo: sampleLogo('mlask')`. `null`: this place has none, so its first letter is drawn. */
export function sampleLogo(key: string): Photo | null {
  const color = PLATES[key];
  return color ? { id: `logo-${key}`, ref: `sample/logo-${key}`, width: 96, height: 96, color, focal: { x: 0.5, y: 0.5 } } : null;
}
