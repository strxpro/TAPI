/** „Załóż konto” in „Profil”: the new account goes on to the questions and hello, over everything, and then there is the city. */
import { router } from '../../shell/app';
import { showAfter } from '../../shell/Welcome';

/** `close` lets go of the sheet only when nothing of it can be seen. */
export function meetNew(close: (ready: true) => void): void {
  showAfter({
    onCovered: () => {
      close(true);
      router.select('guest.city');
    },
  });
}
