/** What the face in the corner is pulled out into: the board of the person on the whole glass. The profile draws it (`cards.points`, see cards.ts). */
import { useEffect } from 'react';
import { useSession } from '../api';
import { router } from './app';
import { chooseCard } from './cards';
import { PANEL, PANEL_TAB, stackOf } from './router';
import { cardOf } from './routes';
import type { SheetProps } from './sheets';

export default function Panel({ active, close }: SheetProps<'me'>) {
  const session = useSession();
  const Board = cardOf('points');
  // „Profil” touched again: the board, from its beginning.
  useEffect(() => router.onReselect((tab) => tab === PANEL_TAB && chooseCard('points')), []);
  // A screen opened from a room comes back to that room; a panel that was put away begins with the board.
  useEffect(() => () => {
    const { nav } = router;
    const waits = [...nav.sheets, ...stackOf(nav).flatMap(({ over }) => over ?? [])].some(({ sheet }) => sheet === PANEL);
    if (!waits) chooseCard('points');
  }, []);
  return <div className="pan" data-world="guest">{session && Board ? <Board session={session} active={active} close={() => close()} /> : null}</div>;
}
