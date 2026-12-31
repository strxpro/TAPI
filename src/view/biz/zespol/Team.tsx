import { useRef, useState } from 'react';
import type { VenueRole } from '../../api/contract';
import { data, describeError, isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Item, List, Person, PinShape, say, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Big, HUE, Part, Sun } from '../dzis/Sun';
import { Trouble, useHere, useLostAccess } from '../dzis/venue';
import '../lokal/common.css';
import { copy } from './copy';
import './zespol.css';

export default function Team({ entryKey }: ScreenProps<'biz.team'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const { id, owner } = useHere();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const [choosing, setChoosing] = useState(false);
  const [full, setFull] = useState(false);
  const team = useQuery('biz.team.list', { venueId: id ?? '' }, { enabled: id !== null });
  useLostAccess(team.error);
  const invite = useMutation('biz.team.invite', {
    onError: (error) => {
      feel('opor');
      if (isApiError(error, 'limit')) setFull(true);
      else say(describeError(error).title, { urgent: true });
    },
  });
  const now = data.serverNow();
  const make = async (role: VenueRole) => {
    if (!id) return;
    const made = await invite.run({ venueId: id, role });
    setChoosing(false);
    if (!made.ok) return;
    feel('zatrzask');
    sheets.open('biz-invite', { inviteId: made.value.id });
  };

  const head = { hue: HUE.guests, name: t('title'), help: 'biz.team', onClose: () => router.back(), scrollRef: box } as const;
  if (team.status === 'error') return <Sun {...head} top={<Trouble error={team.error} onAgain={team.refetch} />} />;
  if (team.status === 'loading') return <Sun {...head} top={<Wait blocks={[1.8, 1, 1]} />} />;
  const { members, invites } = team.data;
  return (
    <Sun
      {...head}
      top={
        <>
          <div className="zs-top">
            <Big value={members.length} unit={t('people', { count: members.length })} share={0.46} />
            <span className="zs-faces" aria-hidden="true">{members.slice(0, 3).map(({ id: key, person }) => <Person key={key} name={person.name} id={person.id} avatar={person.avatar} size={58} silent />)}</span>
          </div>
          {!owner ? <p className="su-note">{t('onlyOwner')}</p> : full ? (
            <div className="b-refused" role="alert">
              <span className="k-square"><Icon name="people" size={16} /></span>
              <div><b>{t('full')}</b><p>{t('fullText')}</p><Button size="small" onPress={(press) => router.push('biz.plan', {}, press)}>{t('plans')}</Button></div>
            </div>
          ) : choosing ? (
            <div className="zs-who k-rise" role="group" aria-label={t('whom')}>
              {(['staff', 'owner'] as const).map((role) => (
                <button key={role} type="button" data-press="" disabled={invite.busy} onPointerDown={() => feel('dotyk')} onClick={() => void make(role)}>
                  <span aria-hidden="true"><PinShape size={46} /><Icon name={role === 'staff' ? 'scan' : 'crown'} size={21} weight={2.1} /></span><b>{words.role[role]}</b><small>{t(role === 'owner' ? 'owns' : 'works2')}</small>
                </button>
              ))}
            </div>
          ) : <Button icon="plus" onPress={() => setChoosing(true)}>{t('invite')}</Button>}
        </>
      }
    >
      <Part title={t('panel')}>
        <div className="su-list"><List label={t('title')}>
          {members.map(({ id: memberId, person, role, me, since }) => (
            <Item
              key={memberId}
              start={<Person name={person.name} id={person.id} avatar={person.avatar} silent />}
              end={<span className="zs-role" data-role={role}>{words.role[role]}</span>}
              sub={t('since', { date: f.date(since, 'long', { now }) })}
              {...((owner || me) && { onPress: () => sheets.open('biz-member', { memberId }) })}
            >
              {me ? `${person.name} (${t('me')})` : person.name}
            </Item>
          ))}
        </List></div>
        {owner ? <p className="su-text">{t(members.length === 1 ? 'alone' : 'note')}</p> : null}
      </Part>
      {owner && invites.length ? (
        <Part title={t('waiting')}>
          {invites.map((one) => (
            <button key={one.id} type="button" className="zs-invite" data-press="" {...barwa(HUE.points)} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-invite', { inviteId: one.id })}>
              <b>{one.code.replace(/(.{4})/, '$1 ')}</b><small>{words.role[one.role]}. {t('works', { date: f.date(one.expiresAt, 'long', { now }) })}</small>
            </button>
          ))}
        </Part>
      ) : null}
    </Sun>
  );
}
