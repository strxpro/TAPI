/**
 * The screen may have changed under a finger that still rests on it. Lifting that finger must not press
 * whatever stands there now, e.g. the button that undoes what the hold has just done.
 */
export function swallowClick() {
  const eat = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    window.removeEventListener('click', eat, true);
  };
  window.addEventListener('click', eat, true);
  setTimeout(() => window.removeEventListener('click', eat, true), 300);
}

/** For a moment nothing inside `where` answers: a finger that was still tapping means the screen that has just gone. */
export function deafFor(ms: number, where: string): void {
  const eat = (event: Event) => {
    if (!(event.target instanceof Element) || !event.target.closest(where)) return;
    event.stopPropagation();
    event.preventDefault();
  };
  for (const kind of ['pointerdown', 'click']) {
    window.addEventListener(kind, eat, true);
    setTimeout(() => window.removeEventListener(kind, eat, true), ms);
  }
}
