/** Which colour is what in a conversation. Everything else follows from `barwa()`. */
import type { Id, ReactionKey, StickerKey, TalkCard, TalkSign, TalkTheme } from '../../api/contract';
import type { SampleId } from '../../kit';
import { hueFor } from '../../theme/tokens';

/** The colour of a conversation: the ground from edge to edge. The same for everybody inside. */
export const THEME_HUE: Record<TalkTheme, number> = { mint: 166, sky: 232, lilac: 293, rose: 355, peach: 56, lemon: 92, sand: 76, coral: 37 };

const apart = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);
/** My bubbles are painted in my colour. On a ground of nearly the same one they take the one across the circle, or they would melt into it. */
export function mineHue(me: Id, theme: TalkTheme): number {
  const [own, ground] = [hueFor(me), THEME_HUE[theme]];
  // From the rose that lies in the green, which no person is: a little further, to the lagoon.
  return apart(own, ground) < 40 ? (ground + (theme === 'rose' ? 210 : 150)) % 360 : own;
}

export const REACTION_HUE: Record<ReactionKey, number> = { heart: 355, haha: 92, wow: 232, sad: 262, clap: 62, fire: 37, yes: 156, no: 293 };

/** A sticker is a thing cut out of a photograph, on a colour, with a white edge. */
const thing = (name: SampleId, width: number, height: number) => ({ ref: `sample/${name}`, width, height });
export const STICKER_ART: Record<StickerKey, { cut: { ref: string; width: number; height: number }; hue: number; turn: number }> = {
  hello: { cut: thing('rzecz-kapelusz', 220, 174), hue: 92, turn: -8 },
  coming: { cut: thing('rzecz-rower', 420, 259), hue: 156, turn: -4 },
  hungry: { cut: thing('rzecz-burger', 362, 400), hue: 37, turn: 4 },
  coffee: { cut: thing('rzecz-kawa', 420, 299), hue: 232, turn: 6 },
  dance: { cut: thing('wycinek-plyta', 640, 639), hue: 325, turn: -10 },
  goodnight: { cut: thing('rzecz-latarnia', 219, 480), hue: 262, turn: 5 },
  thanks: { cut: thing('rzecz-hortensje', 393, 440), hue: 355, turn: -5 },
  where: { cut: thing('wycinek-trabka', 720, 448), hue: 62, turn: 8 },
};

/** The colour and the sign of a new group: ones that none of mine has yet, so two of them never look alike. */
export function freshLook(mine: readonly Pick<TalkCard, 'theme' | 'sign'>[]): { theme: TalkTheme; sign: TalkSign } {
  const rarest = <K extends string>(all: readonly K[], used: readonly (K | null)[]): K => [...all].sort((a, b) => used.filter((one) => one === a).length - used.filter((one) => one === b).length)[0]!;
  return { theme: rarest(['peach', 'mint', 'rose', 'lemon', 'sky', 'coral', 'lilac', 'sand'], mine.map(({ theme }) => theme)), sign: rarest(['pizza', 'cup', 'star', 'sun', 'note', 'cat', 'bike', 'dice', 'plant', 'moon', 'flag', 'key'], mine.map(({ sign }) => sign)) };
}
