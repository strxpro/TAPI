import { useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { EventCard, Id, VenueCard } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Empty, feel, Offline, Photo, Problem, Screen, Text, TextButton, toneFor, Wait, Word, type Press, type Tone } from '../../kit';
import { gate, router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Room, sayWhy } from '../ustawienia/parts';
import { copy } from './copy';

type Kept = { type: 'venue'; id: Id; at: number; card: VenueCard } | { type: 'event'; id: Id; at: number; card: EventCard };
const keyOf = ({ type, id }: Pick<Kept, 'type' | 'id'>) => `${type}-${id}`;

export default function Saved({ entryKey }: ScreenProps<'guest.saved'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const session = useSession();
  const saves = useQuery('saves.list', {}, { enabled: Boolean(session?.me) });
  const problem = useProblem(saves.error, data.serverNow());
  const change = useMutation('saves.set');
  const [editing, setEditing] = useState(false);
  /** Taken off on this visit, at the place where they stood: „Cofnij” waits there. */
  const [gone, setGone] = useState<Kept[]>([]);
  const busy = useRef(new Set<string>());
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const frame = { left: t('saved'), onClose: () => router.back() };
  if (session && !session.me) {
    return <Room {...frame}><Empty title={t('saved')} tone="amber" next={{ name: t('signIn'), onPress: () => void gate.ask('save') }}>{t('savedStranger')}</Empty></Room>;
  }
  if (saves.status === 'loading') return <Room {...frame}><Wait blocks={[1.4, 1, 1]} /></Room>;
  if (saves.status === 'error') {
    return <Room {...frame}>{saves.error.code === 'offline' ? <Offline onAgain={saves.refetch} /> : <Problem title={problem?.title ?? ''} onAgain={saves.refetch}>{t('savedFailed')}</Problem>}</Room>;
  }

  const kept: Kept[] = [
    ...saves.data.events.map((card, at) => ({ type: 'event' as const, id: card.id, at, card })),
    ...saves.data.venues.map((card, at) => ({ type: 'venue' as const, id: card.id, at: saves.data.events.length + at, card })),
  ];
  const all = [...kept];
  for (const one of [...gone].sort((a, b) => a.at - b.at)) if (!kept.some((other) => keyOf(other) === keyOf(one))) all.splice(Math.min(one.at, all.length), 0, one);

  if (!all.length) {
    const { title, body } = words.empty.saved;
    return <Room {...frame}><Empty title={title} next={{ name: words.buttons.findPlaces, onPress: () => router.select('guest.city') }}>{body}</Empty></Room>;
  }

  const set = async (one: Kept, saved: boolean, at: number) => {
    const key = keyOf(one);
    if (busy.current.has(key)) return;
    busy.current.add(key);
    const done = await change.run({ type: one.type, id: one.id, saved });
    busy.current.delete(key);
    if (!done.ok) return sayWhy(done.error);
    feel(saved ? 'klocek' : 'cofnij');
    setGone((before) => (saved ? before.filter((other) => keyOf(other) !== key) : [...before.filter((other) => keyOf(other) !== key), { ...one, at }]));
  };
  const nameOf = (one: Kept) => (one.type === 'venue' ? one.card.name : f.pick(one.card.title));
  const lineOf = (one: Kept) =>
    one.type === 'venue' ? f.open(one.card.open, { now: data.serverNow() }) : one.card.cancelled ? t('cancelled') : f.moment(one.card.startsAt, { now: data.serverNow() });
  const show = (one: Kept, press: Press) => (one.type === 'venue' ? router.push('guest.venue', { venueId: one.id }, press) : router.push('guest.event', { eventId: one.id }, press));

  return (
    <Screen {...frame} scroll scrollRef={box} right={<TextButton onPress={() => setEditing(!editing)}>{editing ? t('done') : t('change')}</TextButton>}>
      {all.map((one, i) => {
        const key = keyOf(one);
        const off = gone.some((other) => keyOf(other) === key) && !kept.some((other) => keyOf(other) === key);
        const tone: Tone = one.type === 'venue' ? toneFor(one.id) : one.card.venue ? toneFor(one.card.venue.id) : 'active';
        const name = nameOf(one);
        if (off) {
          return (
            <Block key={key} height={84} pad="14px 20px" label={`${t('undo')}: ${name}`} onPress={() => void set(one, true, i)}>
              <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', gap: 14 }}>
                <Text kind="small" style={{ flex: 1, minWidth: 0 }}>{name}<br />{t('gone')}</Text>
                <Word align="end" valign="middle" style={{ flex: '1 1 0' }}>{t('undo')}</Word>
              </div>
            </Block>
          );
        }
        const long = name.length > 14;
        const cover = one.card.cover ?? (one.type === 'event' ? (one.card.venue?.cover ?? null) : null);
        return (
          <Block
            key={key}
            tone={tone}
            height={editing ? 132 : i === 0 ? 270 : long ? 204 : 168}
            pad="18px 20px 16px"
            {...(!editing && { morph: `${one.type}-${one.id}` })}
            label={editing ? t('remove', { name }) : `${name}. ${lineOf(one)}`}
            onPress={(press) => (editing ? void set(one, false, i) : show(one, press))}
          >
            {editing ? (
              <><Word valign="middle">{name}</Word><Text kind="small" style={{ marginTop: 8 }}>{words.buttons.remove}</Text></>
            ) : (
              <>
                <Word height={i === 0 ? 108 : long ? 92 : 66} grow={0}>{name}</Word>
                <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'end' }}><Text kind="small" style={{ maxWidth: '55%' }}>{lineOf(one)}</Text></div>
                <Photo photo={cover} shape="round" style={{ position: 'absolute', right: 12, bottom: 12, height: i === 0 ? 124 : 74, width: i === 0 ? 124 : 74 }} />
              </>
            )}
          </Block>
        );
      })}
    </Screen>
  );
}
