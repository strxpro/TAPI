/** The card on its way to a story or into a capsule. It is taken once; whoever turns back on the way takes it back (`keepCard`). */
import type { Shot } from '../relacje/photo';

interface Given {
  to: 'story' | 'capsule';
  shot: Shot;
  /** The sentence from the back, may be empty. */
  text: string;
}
let given: Given | null = null;

export const handCard = (card: Given): void => void (given = card);
export const keepCard = (): void => void (given = null);
export function takeCard(to: Given['to']): Given | null {
  if (given?.to !== to) return null;
  const card = given;
  given = null;
  return card;
}
