/** „Idę” and „Zapisz” of an event. Friends see who is going, and the first time the app says so at once. */
import { useMutation } from '../../api';
import type { EventCard } from '../../api/contract';
import { feel, Icon, Person, say } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { overFoot } from './foot';
import { useSave } from './rows';
import { words } from './words';

/** The first friends who are going: more faces would only be a crowd. */
const FACES = 3;

export function useGoing(event: Pick<EventCard, 'id' | 'going'>): { on: boolean; busy: boolean; toggle(): void } {
  const t = useT(words);
  const w = glossary[useLocale()];
  const save = useMutation('saves.set', { reason: 'save' });
  const on = event.going === true;
  const set = async (going: boolean): Promise<void> => {
    const done = await save.run({ type: 'event', id: event.id, saved: true, going });
    if (!done.ok) {
      if (done.error) say(done.error.code === 'offline' ? w.errors.offline.title : done.error.code === 'expired' ? t('tooLate') : w.errors.server.title, { urgent: true });
      return;
    }
    feel(going ? 'stempel' : 'cofnij');
    if (going) say(t('goingSay'), { undo: () => void set(false), ...overFoot() });
  };
  return { on, busy: save.busy, toggle: () => void (save.busy || set(!on)) };
}

/** Who goes: the friends with their faces and names, and how many people altogether. Nobody yet: no line at all. */
export function Going({ event }: { event: EventCard }) {
  const t = useT(words);
  const f = useFormat();
  const friends = (event.friendsGoing ?? []).slice(0, FACES);
  const all = event.goingCount ?? 0;
  if (!friends.length && all <= (event.going ? 1 : 0)) return null;
  const names = new Intl.ListFormat(f.locale).format(friends.map(({ name }) => name.split(' ')[0]!));
  return (
    <p className="ev-going">
      {friends.length ? <span className="od-faces" aria-hidden="true">{friends.map((person) => <Person key={person.id} name={person.name} id={person.id} avatar={person.avatar} size={36} silent />)}</span> : null}
      <span><b>{friends.length ? t('goingWho', { names }) : t('goingAll', { count: all })}</b>{friends.length && all > friends.length ? <small>{t('goingAll', { count: all })}</small> : null}</span>
    </p>
  );
}

/** Beside the photograph on the first screen. */
export function Acts({ event }: { event: EventCard }) {
  const t = useT(words);
  const f = useFormat();
  const going = useGoing(event);
  const save = useSave('event', event);
  const title = f.pick(event.title);
  const friends = (event.friendsGoing ?? []).slice(0, FACES);
  const who = friends.map(({ name }) => name.split(' ')[0]!);
  return (
    <>
      <button type="button" className="od-act" data-press="" aria-pressed={event.saved} aria-busy={save.busy || undefined} aria-label={t(event.saved ? 'rememberedNamed' : 'rememberNamed', { name: title })} onClick={save.toggle}>
        <Icon name="bookmark" size={19} weight={2.4} filled={event.saved} /><small>{t(event.saved ? 'rememberedShort' : 'remember')}</small>
      </button>
      <button type="button" className="od-act od-go" data-press="" aria-pressed={going.on} aria-busy={going.busy || undefined} aria-label={[t(going.on ? 'notGoingNamed' : 'goingNamed', { name: title }), who.length ? t('alsoGoing', { names: new Intl.ListFormat(f.locale).format(who) }) : null].filter(Boolean).join('. ')} onClick={going.toggle}>
        {going.on ? <Icon name="check" size={20} weight={3} /> : null}<b>{t('goingWord')}</b>
        {friends.length ? <span className="od-faces" aria-hidden="true">{friends.map((person) => <Person key={person.id} name={person.name} id={person.id} avatar={person.avatar} size={30} silent />)}</span> : null}
      </button>
    </>
  );
}
