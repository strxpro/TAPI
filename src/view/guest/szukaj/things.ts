/** The thing and the colour of every filter that is a picture. */
import type { Cut } from '../../kit';
import { sampleOf, THINGS } from '../../kit/samples';

export interface Shown {
  hue: number;
  cut: Cut | null;
}
const of = (id: string): Cut | null => sampleOf(id)?.cut ?? null;
export const SHOWN = {
  open: { hue: 291, cut: THINGS.latarnia },
  booking: { hue: 350, cut: of('wieczor-1') },
  offer: { hue: 91, cut: of('oferta-lemoniada') },
  near: { hue: 230, cut: THINGS.rower },
  event: { hue: 38, cut: of('scena-1') },
  followed: { hue: 156, cut: THINGS.hortensje },
  cheap: { hue: 38, cut: of('piekarnia-1') },
  plan: { hue: 244, cut: THINGS.mariacki },
} as const satisfies Record<string, Shown>;
