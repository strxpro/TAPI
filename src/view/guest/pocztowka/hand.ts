/** What belongs to whoever writes the card: the sentences of today and the card on its way out. Another person on the same phone finds nothing of it. */
import { data } from '../../api';
import type { Id } from '../../api/contract';
import type { Shot } from '../relacje/photo';

interface Given {
  to: 'story' | 'capsule';
  shot: Shot;
  /** The sentence from the back, may be empty. A picture for a story has it already. */
  text: string;
  /** The colour of the table under the card in the picture. */
  hue: number;
}
let given: Given | null = null;
/** They stay while the app is open, also when the card has been closed. */
const sentences = new Map<string, string>();

let whose: Id | null = null;
const watch = (): void => {
  if (data.person === whose) return;
  whose = data.person;
  given = null;
  sentences.clear();
};
watch();
data.subscribe(watch);

/** `card`: whose, of which day and town. */
export const sentenceOf = (card: string): string => sentences.get(card) ?? '';
export const keepSentence = (card: string, text: string): void => void sentences.set(card, text);

/** The card on its way to a story or into a capsule. It is taken once; whoever turns back on the way takes it back (`keepCard`). */
export const handCard = (card: Given): void => void (given = card);
export const keepCard = (): void => void (given = null);
export function takeCard(to: Given['to']): Given | null {
  if (given?.to !== to) return null;
  const card = given;
  given = null;
  return card;
}
