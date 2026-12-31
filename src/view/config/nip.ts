/** The number of a Polish company without „PL”, spaces and dashes, or `null` when its last digit does not prove the other nine. */
export function cleanNip(typed: string): string | null {
  const nip = typed.trim().replace(/^PL/i, '').replace(/[\s-]/g, '');
  if (!/^\d{10}$/.test(nip) || /^0+$/.test(nip)) return null;
  const sum = [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((all, weight, i) => all + weight * Number(nip[i]), 0);
  return sum % 11 === Number(nip[9]) ? nip : null;
}
