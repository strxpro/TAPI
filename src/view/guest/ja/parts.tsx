/** What the four cards of the panel share. */
import { useMutation, type ApiError } from '../../api';
import type { Me, Session } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Offline, PodpisLokalu, Problem, say, Wait, ZnakLokalu } from '../../kit';
import { gate, router } from '../../shell/app';
import type { GateReason } from '../../shell/sheets';
import { barwa } from '../../theme';
import { DANGER, Group, Row, sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import './ja.css';

type Place = Parameters<typeof PodpisLokalu>[0]['venue'];

/** The sign and the name of a place in the second line of a row. */
export const Who = ({ venue, note }: { venue: Place; note?: string | null }) => (
  <span className="me-who"><ZnakLokalu venue={venue} size={24} /><span>{venue.name}{note ? <em>{note}</em> : null}</span></span>
);

/** Waiting, no network, or a failure, in one place for all the lists. */
export function Trouble({ list, rows = 3 }: { list: { status: 'loading' | 'error' | 'ready'; error: ApiError | null; refetch(): void }; rows?: number }) {
  const t = useT(copy);
  if (list.status === 'loading') return <Wait rows={rows} />;
  return list.error?.code === 'offline' ? <Offline onAgain={list.refetch} /> : <Problem title={t('savedFailed')} onAgain={list.refetch}>{t('again')}</Problem>;
}

/** The news that the account is on its way out. */
export function Going({ deletion }: { deletion: NonNullable<Me['deletion']> }) {
  const t = useT(copy);
  const f = useFormat();
  const { done } = glossary[useLocale()];
  const keep = useMutation('account.keep');
  const stay = async () => {
    const answer = await keep.run({});
    if (!answer.ok) {
      if (answer.error?.code !== 'conflict') return sayWhy(answer.error);
      feel('odmowa');
      say(t('tooLate'), { urgent: true });
      return;
    }
    feel('zgoda');
    say(done.accountKept);
  };
  return (
    <section className="me-going" {...barwa(DANGER)}>
      <h2>{t('goneBy', { date: f.date(deletion.dueAt) })}</h2>
      <p>{t('goneText')}</p>
      <Button size="small" busy={keep.busy} onPress={() => void stay()}>{t('keep')}</Button>
    </section>
  );
}

/** Somebody without an account, with new terms or with a block: one sentence and one way out. */
export function Outside({ session, title, text, reason = 'account' }: { session: Session; title?: string; text?: string; reason?: GateReason }) {
  const t = useT(copy);
  const { me } = session;
  const blocked = me?.blocked;
  const [name, why, next] = blocked ? [t('blocked'), blocked.text || t('blockedText'), t('write')]
    : !me ? [title ?? t('strangerTitle'), text ?? t('strangerText'), t('open')]
    : me.name ? [t('newTerms'), t('newTermsText'), t('read')]
    : [t('startTitle'), t('startText'), t('finish')];
  return (
    <section className="me-out">
      <h2>{name}</h2>
      <p>{why}</p>
      <Button arrow={!blocked} onPress={() => (blocked ? router.push('guest.help') : void gate.ask(reason))}>{next}</Button>
      {blocked ? <Group><Row icon="user" onPress={(press) => router.push('guest.account', {}, press)}>{t('yourAccount')}</Row></Group> : null}
      {me ? null : <small>{t('already')}</small>}
    </section>
  );
}
