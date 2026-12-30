import { useState } from 'react';
import { data, describeError, isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, feel, Hold, Icon, Person, say, Segments, SheetHead, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { useHere } from '../dzis/venue';
import { Ask } from '../lokal/common';
import { copy } from './copy';
import './zespol.css';

export default function Member({ params, close }: SheetProps<'biz-member'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const { id, venue, owner } = useHere();
  const [last, setLast] = useState(false);
  const team = useQuery('biz.team.list', { venueId: id ?? '' }, { enabled: id !== null });
  const onError = (error: unknown) => {
    if (isApiError(error, 'conflict') && error.details.reason === 'last_one') {
      feel('opor');
      setLast(true);
    } else say(describeError(error).title, { urgent: true });
  };
  const setRole = useMutation('biz.team.setRole', { onError });
  const remove = useMutation('biz.team.remove', { onError });
  if (!id || team.status === 'loading') return <Wait blocks={[1, 1]} />;
  const member = team.data?.members.find((one) => one.id === params.memberId);
  if (!member) return <Empty title={t('gone')} next={{ name: words.buttons.close, onPress: () => close() }} />;
  const { person, role, me } = member;
  const name = person.name;
  const out = async () => {
    const done = await remove.run({ venueId: id, memberId: member.id });
    if (!done.ok) return;
    say(me ? t('left') : t('removed', { name }));
    close();
    // Somebody who left has nothing to see here: the list says which venue is next, or that there is none.
    if (me) data.refreshAll();
  };
  return (
    <div className="b-form">
      <div className="zs-head">
        <Person name={name} id={person.id} avatar={person.avatar} size={60} silent />
        <SheetHead title={name} sub={t('since', { date: f.date(member.since, 'long', { now: data.serverNow() }) })} />
      </div>
      {last ? (
        <div className="b-refused k-rise" role="alert"><span className="k-square"><Icon name="info" size={16} /></span><div><b>{t('last')}</b><p>{t('lastText')}</p></div></div>
      ) : null}
      {owner ? (
        <Ask name={t('role')}>
          <Segments
            label={t('role')}
            value={role}
            options={(['staff', 'owner'] as const).map((one) => ({ id: one, name: words.role[one] }))}
            onChange={(next) => void setRole.run({ venueId: id, memberId: member.id, role: next }).then(({ ok }) => {
              if (!ok) return;
              setLast(false);
              say(t('changed', { name, role: words.role[next] }));
            })}
          />
          <p className="b-hint">{t(role === 'owner' ? 'owns' : 'works2')}</p>
        </Ask>
      ) : null}
      {owner || me ? (
        <div className="b-hug">
          <Hold tone="card" height={56} pad="0 20px" busy={remove.busy} label={me ? t('holdLeave', { venue: venue?.name ?? '' }) : t('holdRemove', { name })} onDone={() => void out()} key={String(last)}><span className="b-hold">{me ? t('leave') : t('remove')}</span></Hold>
          <p className="b-hint b-mid">{t('holdHow')}</p>
        </div>
      ) : null}
    </div>
  );
}
