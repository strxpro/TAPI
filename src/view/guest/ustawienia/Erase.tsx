/** Deleting the account: what goes, in the person's own numbers, and one hold that cannot happen by accident. */
import { data, useMutation, useProblem, useQuery, useSession } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, Icon, say } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { leave } from './leave';
import { useInk } from './parts';

export default function Erase({ close }: SheetProps<'erase'>) {
  const t = useT(copy);
  const f = useFormat();
  const { done } = glossary[useLocale()];
  const session = useSession();
  const me = session?.me;
  const points = useQuery('points.get', {}, { enabled: Boolean(me?.termsAccepted && !me.blocked) }).data?.balance ?? 0;
  const mine = useQuery('biz.venues.mine', {}, { enabled: Boolean(me && session?.hasVenues) });
  const remove = useMutation('account.delete');
  const problem = useProblem(remove.error, data.serverNow());
  const ink = useInk('glina');
  const responsible = mine.data?.some(({ role, access }) => role === 'owner' && access === 'active');

  const goAway = async (): Promise<boolean> => {
    const answer = await remove.run({ confirm: true });
    // The first try may have worked and only its answer got lost.
    const gone = answer.ok ? answer.value.status === 'deleted' : answer.error?.code === 'not_signed_in';
    if (gone) {
      feel('zgoda');
      await leave().catch(() => {});
      say(done.accountDeleted, { urgent: true });
    } else if (answer.ok) {
      feel('zgoda');
      say(done.accountScheduled.replace('{date}', answer.value.status === 'scheduled' ? f.date(answer.value.dueAt) : ''));
    } else {
      feel('odmowa');
      return false;
    }
    close();
    return true;
  };
  return (
    <div className="u-sheet" {...ink}>
      <span className="u-mark"><Icon name="trash" size={22} /></span>
      {/* The refusal takes the place of the list: it is the news. */}
      {problem ? (
        <div role="alert" className="u-sheet k-quick"><h1>{problem.title}</h1><p>{problem.body}</p></div>
      ) : (
        <>
          <h1>{t('deleteTitle')}</h1>
          <p>{responsible ? t('deleteVenue') : t('deleteStays')}</p>
          <ul className="u-lose">
            <li>{points > 0 ? t('losePoints', { points: f.points(points) }) : t('loseRewards')}</li>
            <li>{t('loseSaved')}</li>
            <li>{t('loseBookings')}</li>
            <li>{t('loseTraces')}</li>
          </ul>
        </>
      )}
      {/* Trying again helps with a lost connection, not with being the last admin. */}
      {remove.error?.code === 'conflict' ? null : <Hold label={t('deleteLabel')} busy={remove.busy} onDone={goAway}><span className="u-hold">{t('deleteHold')}</span></Hold>}
      <Button look="quiet" disabled={remove.busy} onPress={() => { feel('cofnij'); close(); }}>{t('keepAccount')}</Button>
    </div>
  );
}
