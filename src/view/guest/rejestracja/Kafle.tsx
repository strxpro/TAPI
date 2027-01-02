/** One question, a few big tiles. A touch is the whole answer. */
import { useState, type ReactNode } from 'react';
import { useMutation } from '../../api';
import type { GoesWith, HeardFrom } from '../../api/contract';
import { GOES_WITH, HEARD_FROM } from '../../config/business';
import { useT } from '../../i18n/core';
import { feel, type SampleId } from '../../kit';
import { barwa } from '../../theme';
import { sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import { Thing } from './rzeczy';
import './skad.css';

interface Look { hue: number; cut?: readonly [SampleId, number, number]; drawn?: 'heart' | 'play' | 'sign'; size: number }
const WAYS: Record<HeardFrom, Look> = {
  friend: { hue: 293, cut: ['rzecz-kapelusz', 220, 174], size: 92 },
  instagram: { hue: 325, drawn: 'heart', size: 84 },
  tiktok: { hue: 203, drawn: 'play', size: 84 },
  sticker: { hue: 92, drawn: 'sign', size: 84 },
  venue: { hue: 22, cut: ['wycinek-burger', 768, 860], size: 124 },
  other: { hue: 262, cut: ['rzecz-rower', 420, 259], size: 116 },
};
const PEOPLE: Record<GoesWith, Look> = {
  friends: { hue: 22, cut: ['wycinek-pizza', 632, 640], size: 84 },
  partner: { hue: 355, cut: ['wycinek-swieca', 342, 620], size: 108 },
  family: { hue: 203, cut: ['rzecz-lody', 347, 460], size: 104 },
  alone: { hue: 262, cut: ['rzecz-ksiazki', 248, 520], size: 108 },
  work: { hue: 92, cut: ['rzecz-kawa', 420, 299], size: 104 },
};

/** `said`: the answer given before. `onSaved`: the new one is with us. */
export function Kafle({ ask, said, onSaved }: { ask: 'heard' | 'with'; said?: string | null | undefined; onSaved(): void }) {
  const t = useT(copy);
  const update = useMutation('profile.update');
  const [picked, setPicked] = useState<string | null>(null);
  const pick = async (id: string, answer: { heardFrom: HeardFrom } | { goesWith: GoesWith }) => {
    if (picked) return;
    feel('zatrzask');
    setPicked(id);
    const done = await update.run(answer);
    if (done.ok) return onSaved();
    setPicked(null);
    sayWhy(done.error);
  };
  const tile = (id: HeardFrom | GoesWith, { hue, cut, drawn, size }: Look, answer: { heardFrom: HeardFrom } | { goesWith: GoesWith }) => (
    <button key={id} type="button" data-press="" data-picked={(picked ?? said) === id || undefined} aria-pressed={said ? (picked ?? said) === id : undefined} {...barwa(hue)} onClick={() => void pick(id, answer)}>
      <b>{t(id)}</b><small>{t(`${id}Say`)}</small>
      <span className="sd-thing" data-from={id}>{cut ? <Thing thing={{ cut }} size={size} /> : drawn ? <svg className="rysunek" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">{DRAWN[drawn]}</svg> : null}</span>
    </button>
  );
  return (
    <div className="sd-ways" aria-busy={update.busy || undefined}>
      {ask === 'heard' ? HEARD_FROM.map((id) => tile(id, WAYS[id], { heardFrom: id })) : GOES_WITH.map((id) => tile(id, PEOPLE[id], { goesWith: id }))}
    </div>
  );
}

const DRAWN: Record<'heart' | 'play' | 'sign', ReactNode> = {
  heart: <><path className="w" d="M24 6h52a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H52L32 95V76h-8A16 16 0 0 1 8 60V22A16 16 0 0 1 24 6z" /><path className="a" d="M50 66C32 54 27 46 27 38a11.500 11.500 0 0 1 23-4 11.500 11.500 0 0 1 23 4c0 8-5 16-23 28z" /><path className="b" d="M61.500 26A11.500 11.500 0 0 1 73 38c0 8-5 16-23 28 9-10 17-22 11.500-40z" opacity=".22" /></>,
  play: <><rect className="b" x="22" y="2" width="56" height="96" rx="13" /><rect className="w" x="28" y="9" width="44" height="82" rx="7" /><path className="a" d="M40 34v30a4 4 0 0 0 6 3.400l24-14.500a4 4 0 0 0 0-7L46 30.600a4 4 0 0 0-6 3.400z" /><path className="b" d="M46 67.400 70 53a4 4 0 0 0 0-7l-6-3.500c1 8-6 18-22 24.500a4 4 0 0 0 4 .400z" opacity=".25" /></>,
  sign: <><path className="b" d="M14 88h72a6 6 0 0 1 6 6v2H8v-2a6 6 0 0 1 6-6z" /><path className="w" d="M50 4c22 0 38 15 38 37 0 27-20 42-38 49-18-7-38-22-38-49C12 19 28 4 50 4z" /><path className="b" d="M38 24h12v12h14v11H50v11c0 5 3 7 8 7h6v11h-8c-12 0-18-6-18-17V47h-8V36h8z" /><circle className="a" cx="64" cy="25" r="7" /></>,
};
