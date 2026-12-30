/** Money the way people write it: "12,5", "12.50", "1 200", "12,50 zł". Whole grosze, no rounding of floats. */

/** `null` = nothing written, `undefined` = not a price. */
export function readMoney(text: string): number | null | undefined {
  const clean = text.replace(/zł|pln/gi, '').replace(/[\s\u00a0\u202f]/g, '');
  if (!clean) return null;
  const parts = /^(\d{1,6})(?:[.,](\d{0,2}))?$/.exec(clean);
  if (!parts) return undefined;
  return Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'));
}

/** For the field, without the unit: 1250 → "12,50", 1200 → "12". */
export function writeMoney(grosze: number | null | undefined, comma: string): string {
  if (grosze === null || grosze === undefined) return '';
  const rest = grosze % 100;
  return `${Math.floor(grosze / 100)}${rest ? `${comma}${String(rest).padStart(2, '0')}` : ''}`;
}
