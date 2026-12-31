/**
 * Work that nobody waits for: the engine of the map, the code of screens that may be opened later. While the welcome
 * plays it stands aside, because a script that is busy for a tenth of a second is a tenth of a second without a picture.
 */
let gate: Promise<void> = Promise.resolve();
let open = (): void => undefined;

/** The welcome has begun. */
export function holdBackground(): void {
  open();
  gate = new Promise((resolve) => { open = resolve; });
}
/** It has left the screen, or there will be none. */
export const releaseBackground = (): void => open();
/** Settled at once when nothing is playing. */
export const whenCalm = (): Promise<void> => gate;

/** Runs `work` so many ms after things are calm. Returns the way to call it off. */
export function afterCalm(work: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let off = false;
  void gate.then(() => {
    if (!off) timer = setTimeout(work, ms);
  });
  return () => {
    off = true;
    clearTimeout(timer);
  };
}
