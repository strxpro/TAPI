/** What can be done with a crew of mine: open it to the town, close it again, bury a capsule together, look who is in it. */
import { useState } from 'react';
import { useMutation, useProblem, useQuery, useTown } from '../../api';
import type { GroupTopic } from '../../api/contract';
import { GROUP_TOPICS, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Area, Button, feel, Icon, SheetHead, useAct, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { THEME_HUE } from '../rozmowa/look';
import { ZnakRozmowy } from '../rozmowa/parts';
import { Gap, Refusal, serverNow, Trouble } from './parts';
import { words } from './words';
import '../rozmowa/talk.css';
import './ekipa.css';

const TOPICS = Object.keys(GROUP_TOPICS) as GroupTopic[];

export default function OpenSheet({ params: { talkId }, close }: SheetProps<'crew-open'>) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const { town } = useTown();
  const talk = useQuery('talks.get', { talkId });
  const groups = useQuery('groups.list', {});
  const [topic, setTopic] = useState<GroupTopic | null>(null);
  const [about, setAbout] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const publish = useMutation('groups.publish', { reason: 'crew' });
  const shut = useMutation('groups.unpublish');
  const problem = useProblem(publish.error, serverNow());
  const open = groups.data?.mine.find(({ id }) => id === talkId)?.open ?? null;
  const chosen = topic ?? open?.topic ?? null;
  const said = about ?? open?.about ?? '';
  const send = useAct(async () => {
    if (!chosen) return false;
    const done = await publish.run({ talkId, topic: chosen, town: open?.town.id ?? town.id, ...(said.trim() && { about: said.trim() }) });
    if (done.ok) { feel('stempel'); setEditing(false); }
    return done;
  });
  const end = useAct(() => shut.run({ talkId }));
  if (talk.status === 'error') return <Trouble error={talk.error} height={300} onAgain={() => void talk.refetch()} />;
  if (talk.status === 'loading' || groups.status === 'loading') return <Wait blocks={[1, 0.7, 0.7]} height={300} />;
  const { name, members, can } = talk.data;
  const lead = talk.data.people.some(({ me, owner }) => me && owner);
  const leave = (run: () => void) => { close(); run(); };
  return (
    <div {...barwa(THEME_HUE[talk.data.theme])}>
      <header className="zn-crewhead"><ZnakRozmowy talk={talk.data} size={72} /><SheetHead title={name} sub={`${counted(locale, members, 'person')}${open ? `, ${t('isOpenIn', { town: f.pick(open.town.name) })}` : ''}`} onClose={() => close()} /></header>
      <Gap>
        {editing ? null : (
          <div className="zn-three">
            <button type="button" className="zn-tool" data-press="" onClick={() => { feel('dotyk'); leave(() => router.push('guest.talk', { talkId })); }}><Icon name="chat" size={22} />{t('write')}</button>
            <button type="button" className="zn-tool" data-press="" onClick={() => { feel('dotyk'); leave(() => router.push('guest.talk-about', { talkId })); }}><Icon name="people" size={22} />{t(can.edit ? 'peopleAndLook' : 'peopleIn')}</button>
            <button type="button" className="zn-tool" data-press="" onClick={() => { feel('dotyk'); leave(() => router.push('guest.capsule-new', { talkId })); }}><Icon name="clock" size={22} />{t('capsule')}</button>
          </div>
        )}
        {lead ? (!open || editing ? (
          <section className="zn-publish">
            <h2>{t(open ? 'change' : 'openIt')}</h2>
            <p>{t('openText', { town: f.pick(open?.town.name ?? town.name) })}</p>
            <div className="zn-topics" role="radiogroup" aria-label={t('topic')}>
              {TOPICS.map((id) => <button key={id} type="button" role="radio" aria-checked={chosen === id} data-press="" onClick={() => { feel('wybor'); setTopic(id); }}>{f.pick(GROUP_TOPICS[id])}</button>)}
            </div>
            <Area label={t('aboutGroup')} hint={t('aboutHint')} value={said} onChange={setAbout} max={TEXT.groupAbout} {...(problem?.fields.about && { error: problem.fields.about })} />
            <Refusal error={publish.error} />
            <Button act={send} disabled={!chosen}>{chosen ? t(open ? 'save' : 'openNow') : t('pickTopic')}</Button>
          </section>
        ) : (
          <section className="zn-publish">
            <h2>{f.pick(GROUP_TOPICS[open.topic])}</h2>
            {open.about ? <p>{open.about}</p> : null}
            <div className="zn-two"><Button look="soft" onPress={() => setEditing(true)}>{t('change')}</Button><Button look="soft" act={end}>{t('closeGroup')}</Button></div>
            <Refusal error={shut.error} />
          </section>
        )) : null}
      </Gap>
    </div>
  );
}
