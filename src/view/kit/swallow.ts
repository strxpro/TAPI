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
