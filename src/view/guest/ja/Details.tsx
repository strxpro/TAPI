/** What the account knows about the person, and the news that it is on its way out. */
import { useMutation } from '../../api';
import type { Me } from '../../api/contract';
import { INTERESTS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, say } from '../../kit';
import { router, sheets } from '../../shell/app';
import { Group, sayWhy, useInk } from '../ustawienia/parts';
import { copy } from './copy';
import './ja.css';

export function Details({ me }: { me: Me }) {
  const t = useT(copy);
  const f = useFormat();
  const [first, second, ...rest] = me.interests.map((id) => f.pick(INTERESTS[id].name));
  const likes = [first, second, rest.length ? `+${rest.length}` : null].filter(Boolean).join(', ');
  return (
    <Group title={t('yourData')} aside={
      <button type="button" className="me-edit" data-press="" aria-label={t('edit')} onClick={() => { feel('dotyk'); sheets.open('profile'); }}><Icon name="edit" size={13} weight={2} />{t('change')}</button>
    }>
      <dl className="me-facts">
        <div><dt>{t('name')}</dt><dd>{me.name}</dd></div>
        <div><dt>{t('email')}</dt><dd>{me.email}</dd></div>
        <div><dt>{t('since')}</dt><dd>{f.date(me.createdAt)}</dd></div>
        <button type="button" data-press="" onClick={() => { feel('dotyk'); router.push('guest.interests'); }}>
          <span>{t('likes')}</span><b data-none={!likes || undefined}>{likes || t('likesPick')}</b><Icon name="next" size={15} weight={2} className="u-row-next" />
        </button>
      </dl>
    </Group>
  );
}

export function Going({ deletion }: { deletion: NonNullable<Me['deletion']> }) {
  const t = useT(copy);
  const f = useFormat();
  const { done } = glossary[useLocale()];
  const keep = useMutation('account.keep');
  const ink = useInk('glina');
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
    <section className="me-going" {...ink}>
      <h2>{t('goneBy', { date: f.date(deletion.dueAt) })}</h2>
      <p>{t('goneText')}</p>
      <Button size="small" busy={keep.busy} onPress={() => void stay()}>{t('keep')}</Button>
    </section>
  );
}
