import { useRef, useState } from 'react';
import type { VenueRole } from '../../api/contract';
import { data, describeError, isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Item, List, Person, say, Screen, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, useHere, useLostAccess } from '../dzis/venue';
import { Title } from '../lokal/common';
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

  return (
    <Screen scroll scrollRef={box} left={<Title>{t('title')}</Title>} onClose={() => router.back()}>
      {team.status === 'error' ? <Trouble error={team.error} onAgain={team.refetch} /> : team.status === 'loading' ? <Wait rows={4} /> : (
        <>
          <p className="b-lead">{t('lead', { count: team.data.members.length })}</p>
          <List label={t('title')}>
            {team.data.members.map(({ id: memberId, person, role, me, since }) => (
              <Item
                key={memberId}
                start={<Person name={person.name} id={person.id} avatar={person.avatar} silent />}
                end={<span className={role === 'staff' ? 'k-tag zs-quiet' : 'k-tag'}>{words.role[role]}</span>}
                sub={t('since', { date: f.date(since, 'long', { now }) })}
                {...((owner || me) && { onPress: () => sheets.open('biz-member', { memberId }) })}
              >
                {me ? `${person.name} (${t('me')})` : person.name}
              </Item>
            ))}
          </List>
          {!owner ? <p className="b-hint">{t('onlyOwner')}</p> : full ? (
            <div className="b-refused">
              <span className="k-square"><Icon name="people" size={16} /></span>
              <div><b>{t('full')}</b><p>{t('fullText')}</p><Button size="small" look="soft" onPress={(press) => router.push('biz.plan', {}, press)}>{t('plans')}</Button></div>
            </div>
          ) : choosing ? (
            <div className="zs-who k-rise" role="group" aria-label={t('whom')}>
              <p className="k-eyebrow">{t('whom')}</p>
              <List label={t('whom')}>
                {(['staff', 'owner'] as const).map((role) => (
                  <Item key={role} icon={role === 'staff' ? 'scan' : 'crown'} sub={t(role === 'owner' ? 'owns' : 'works2')} disabled={invite.busy} onPress={() => void make(role)}>{words.role[role]}</Item>
                ))}
              </List>
            </div>
          ) : (
            <button type="button" className="zs-add" data-press="" onClick={() => (feel('dotyk'), setChoosing(true))}><span className="k-square"><Icon name="plus" size={17} /></span>{t('invite')}</button>
          )}
          {owner && team.data.invites.length ? (
            <List title={t('waiting')}>
              {team.data.invites.map((one) => (
                <Item key={one.id} icon="clock" end={<span className="k-tag zs-quiet">{words.role[one.role]}</span>} sub={t('works', { date: f.date(one.expiresAt, 'long', { now }) })} onPress={() => sheets.open('biz-invite', { inviteId: one.id })}>{one.code.replace(/(.{4})/, '$1 ')}</Item>
              ))}
            </List>
          ) : null}
          {owner ? <p className="b-hint">{t(team.data.members.length === 1 ? 'alone' : 'note')}</p> : null}
        </>
      )}
    </Screen>
  );
}
