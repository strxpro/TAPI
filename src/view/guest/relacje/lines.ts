const LINES = 3;

/** The words in lines no longer than that, `null` when they do not fit whole. */
export function linesIn(text: string, most: number, lines = LINES): string[] | null {
  const out: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    if (!word || word.length > most) return null;
    const last = out.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= most) out[out.length - 1] = `${last} ${word}`;
    else if (out.push(word) > lines) return null;
  }
  return out;
}
