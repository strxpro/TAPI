/**
 * Has the screen on top been scrolled? The kit's `PageHead` says it, the shell's avatar and bottom bar listen
 * and become smaller. CSS can use `html[data-compact]`.
 */
let now = false;
const listeners = new Set<(compact: boolean) => void>();

export const isCompact = (): boolean => now;
export function setCompact(value: boolean): void {
  if (value === now) return;
  now = value;
  document.documentElement.toggleAttribute('data-compact', value);
  listeners.forEach((listener) => listener(value));
}
export function onCompact(listener: (compact: boolean) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
