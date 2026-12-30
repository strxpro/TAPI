import type { Friend, Room, RoomCard } from '../../api/contract';
import { requireSession, useQuery, useSession } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Block, Line, Pair, Screen, Stack, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { cap, firstName, serverNow, Trouble, useWords } from './parts';

export default function Crew(_: ScreenProps<'guest.crew'>) {
  const session = useSession();
  const inside = Boolean(session?.me?.termsAccepted);
  const rooms = useQuery('rooms.mine', {}, { enabled: inside });
  const friends = useQuery('friends.list', {}, { enabled: inside });
  const evening = rooms.data?.find((room) => Date.parse(room.revealAt) > serverNow());
  const room = useQuery('rooms.get', { roomId: evening?.id ?? '' }, { enabled: evening !== undefined, keepPrevious: true });

  if (session && !inside) return <Nobody signedOut />;
  if (!session || rooms.status === 'loading' || friends.status === 'loading') return <Screen left=" "><Wait blocks={[2, [1, 1], 0.9, 0.55]} /></Screen>;
  if (rooms.status === 'error' || friends.status === 'error') {
    return <Screen left=" "><Trouble error={rooms.error ?? friends.error} onAgain={() => { void rooms.refetch(); void friends.refetch(); }} /></Screen>;
  }
  if (!friends.data.length && !rooms.data.length) return <Nobody />;
  return <Tonight evening={evening} room={room.data?.id === evening?.id ? room.data : undefined} friends={friends.data} more={rooms.data.length - (evening ? 1 : 0)} />;
}

/** Nobody yet: the screen itself is the invitation. */
function Nobody({ signedOut = false }: { signedOut?: boolean }) {
  const t = useT(copy);
  return (
    <Screen left=" ">
      <Stack>
        <Block tone="wine" grow={2.5} pad="24px 22px 24px">
          <Word heading={1} valign="middle">{t('who')}</Word>
          <Text style={{ paddingTop: 12 }}>{t('whoText')}</Text>
        </Block>
        <Block tone="active" grow={0.95} morph="crew-start" onPress={() => void requireSession(() => sheets.open('crew-invite', { kind: 'friend' }), 'crew')}>
          <Word align="middle" valign="middle">{signedOut ? t('start') : t('inviteCrew')}</Word>
        </Block>
        <Line grow={0.62}>
          <Block pad="12px 16px" onPress={() => sheets.open('crew-code', {})}><Word align="middle" valign="middle">{t('haveCode')}</Word></Block>
          <Block pad="12px 16px" grow={1.3} onPress={() => void requireSession(newEvening, 'crew')}><Word align="middle" valign="middle">{t('newEvening')}</Word></Block>
        </Line>
      </Stack>
    </Screen>
  );
}

export async function newEvening(): Promise<void> {
  const made = await sheets.ask('crew-new', {});
  if (made) router.push('guest.room', { roomId: made.roomId });
}

function Tonight({ evening, room, friends, more }: { evening: RoomCard | undefined; room: Room | undefined; friends: readonly Friend[]; more: number }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = useWords();
  return (
    <Screen left={<h1 style={{ font: 'inherit', fontStretch: 'inherit' }}>{words.tabs.guest.crew}</h1>} right={<TextButton onPress={() => sheets.open('crew-evenings', {})}>{more > 0 ? t('evenings') : t('newEvening')}</TextButton>}>
      <Stack>
        {evening ? (
          <Block
            tone={toneFor(evening.leading?.id ?? evening.id)}
            grow={2.1}
            morph={`room-${evening.id}`}
            label={`${t('openEvening', { name: evening.name })}, ${f.moment(evening.startsAt, { now: serverNow() })}`}
            onPress={(press) => router.push('guest.room', { roomId: evening.id }, press)}
          >
            <Pair><span>{cap(f.moment(evening.startsAt, { now: serverNow() }))}</span><span>{evening.unread ? t('fresh', { count: evening.unread }) : counted(locale, evening.members, 'person')}</span></Pair>
            <Word align="middle" valign="middle">{evening.leading?.name ?? evening.name}</Word>
            <Text style={{ paddingTop: 10 }}>{evening.leading ? evening.name : t('noPlace')}</Text>
          </Block>
        ) : (
          <Block tone="wine" grow={2.1} onPress={() => void newEvening()}>
            <Word valign="middle">{t('nextEvening')}</Word>
            <Text>{t('newEvening')}</Text>
          </Block>
        )}
        <People room={evening ? room : undefined} friends={friends} loading={evening !== undefined && !room} />
        <Block tone="active" grow={0.86} pad="16px 22px" onPress={() => sheets.open('crew-invite', evening && room?.code ? { kind: 'room', code: room.code, name: evening.name } : { kind: 'friend' })}>
          <Word align="middle" valign="middle">{t('inviteCrew')}</Word>
        </Block>
        <Line grow={0.55}>
          <Block pad="10px 16px" onPress={() => sheets.open('crew-friends', {})}><Word align="middle" valign="middle">{t('friends')}</Word></Block>
          <Block pad="10px 16px" morph="ranking" onPress={(press) => router.push('guest.ranking', {}, press)}><Word align="middle" valign="middle">{t('ranking')}</Word></Block>
        </Line>
      </Stack>
    </Screen>
  );
}

const CIRCLES = 3;

/** Who comes tonight, or my friends when there is no evening. Whoever has voted takes more room. */
function People({ room, friends, loading }: { room: Room | undefined; friends: readonly Friend[]; loading: boolean }) {
  const t = useT(copy);
  if (loading) return <Line grow={1.25}><Block shape="round" /><Block shape="round" /></Line>;
  const voted = new Set(room?.votes.flatMap(({ voters }) => voters));
  const people = (room ? room.people.filter(({ me }) => !me).sort((a, b) => Number(voted.has(b.id)) - Number(voted.has(a.id))) : friends).map(({ id, name }) => ({ id, name }));
  if (!people.length) return null;
  const shown = people.slice(0, people.length > CIRCLES ? CIRCLES - 1 : CIRCLES);
  const rest = people.length - shown.length;
  return (
    <Line grow={1.25}>
      {shown.map(({ id, name }) => (
        <Block key={id} shape="round" tone={toneFor(id)} grow={voted.has(id) ? 1.4 : 1} pad="14px 13%" label={room ? `${name}, ${voted.has(id) ? t('going') : t('maybe')}` : name} onPress={() => sheets.open('crew-person', { personId: id, ...(room && { roomId: room.id }) })}>
          <Word align="middle" valign="middle" lines={1} style={{ maxHeight: 76, margin: 'auto 0' }}>{firstName(name)}</Word>
        </Block>
      ))}
      {rest ? <Block key="rest" shape="round" grow={0.7} pad="14px 10%" label={t('friends')} onPress={() => sheets.open('crew-friends', {})}><Word align="middle" valign="middle" style={{ maxHeight: 76, margin: 'auto 0' }}>{`+${rest}`}</Word></Block> : null}
    </Line>
  );
}
