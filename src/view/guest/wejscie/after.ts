/** „Załóż konto” in „Profil”: the new account opens into two questions and hello, over everything, and then there is the city. */
import { router } from '../../shell/app';
import { showAfter } from '../../shell/Welcome';
import { pinOn } from './start/Pages';

/** `close` lets go of the sheet only when nothing of it can be seen. */
export function meetNew(close: (ready: true) => void): void {
  const frame = document.querySelector('.frame');
  showAfter({
    from: pinOn(frame?.querySelector('.we:not([hidden]) > .sheet-foot .k-button'), frame),
    onCovered: () => {
      close(true);
      router.select('guest.city');
    },
  });
}
