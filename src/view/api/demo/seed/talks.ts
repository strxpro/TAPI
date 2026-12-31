/** Sample conversations: a crew and two friends, with every kind of message in them. The evening is in `people.ts`. */
import type { DateKey, Id, LatLng } from '../../contract';
import type { MessageContent, PlanRow, RoomMemberRow, RoomMessageRow, TalkRow } from '../schema';
import type { BaseRows } from '../store';
import { TALK } from '../../../config/business';
import { HOUR, MINUTE, addDays, instant, iso, toLocal } from '../time';
import { venueId, type Calendar } from './city';
import { samplePhoto } from './photos';
import { SAMPLE_VOICE } from './voice';

type Who = 'first' | 'ola' | 'kuba' | 'mati' | 'zosia';
const idOf = (who: Who): Id => `p-${who}`;

type Line = [who: Who, daysAgo: number, time: string, content: MessageContent, more?: More];
/** `reply` = the number of the message it answers. */
type More = Pick<RoomMessageRow, 'effect'> & { reply?: number; editedAfterMin?: number; reactions?: [Who, NonNullable<RoomMessageRow['reactions']>[number]['key']][] };
const text = (words: string): MessageContent => ({ type: 'text', text: words });
const info = (what: Extract<MessageContent, { type: 'info' }>['info'], personId: Id | null = null): MessageContent => ({ type: 'info', info: what, venueId: null, personId });
/** On the footbridge, where everybody waits for everybody. */
const FOOTBRIDGE: LatLng = { lat: 50.04663, lng: 19.94873 };

export function talksSeed({ now, today, next }: Calendar): BaseRows {
  const at = (daysAgo: number, time: string): number => instant(addDays(today, -daysAgo), time);
  const day = (date: DateKey, time: string): string => iso(instant(date, time));
  const [saturday, sunday] = [next([6], 2), next([7], 2)];
  const option = (id: number, more: { text?: string; venue?: string; at?: string }) => ({ id: String(id), text: more.text ?? null, venueId: more.venue ? venueId(more.venue) : null, at: more.at ?? null });
  const vote = (who: Who, ...optionIds: number[]) => ({ personId: idOf(who), optionIds: optionIds.map(String) });

  const crew: Line[] = [
    ['mati', 21, '18:02', info('created')],
    ['mati', 21, '18:04', text('Zasada jest jedna: kto się spóźnia, ten wybiera deser i nikt nie marudzi.'), { reactions: [['kuba', 'yes'], ['zosia', 'clap']] }],
    ['mati', 21, '18:05', info('pinned')],
    ['zosia', 21, '18:11', info('theme')],
    ['zosia', 21, '18:12', text('Zmieniłam kolor, bo tamten wyglądał jak poczekalnia u dentysty.'), { reactions: [['mati', 'haha']] }],
    ['mati', 20, '09:30', info('added', idOf('ola'))],
    ['ola', 20, '09:41', { type: 'sticker', key: 'hello', venueId: null }],
    ['kuba', 12, '16:20', {
      type: 'poll', topic: 'own', question: 'Która planszówka jedzie w sobotę?', many: false, closedAt: iso(at(11, '12:00')),
      options: [option(1, { text: 'Ta z pociągami' }), option(2, { text: 'Ta, której nikt nie rozumie' }), option(3, { text: 'Zwykłe karty' })],
      votes: [vote('mati', 1), vote('zosia', 2), vote('first', 1), vote('ola', 1)],
    }],
    ['mati', 4, '19:03', { type: 'here', venueId: venueId('zarko'), point: null, until: iso(at(3, '19:03')) }],
    ['mati', 4, '19:04', text('Mam duży stół. Bliżej pieca siada ten, kto przyjdzie pierwszy.')],
    ['kuba', 4, '19:07', { type: 'eta', arriveAt: iso(at(4, '19:30')), moved: true, arrivedAt: iso(at(4, '19:36')), venueId: venueId('zarko') }],
    ['zosia', 4, '20:10', { type: 'photo', photo: samplePhoto('pizza-1'), text: 'Połowy już nie ma. Nie wiem, jak to się stało.' }, { reactions: [['ola', 'sad'], ['kuba', 'haha'], ['first', 'fire']] }],
    ['mati', 1, '17:10', text('Naprawiłem hamulec w rowerze. Sam! Działa!'), { effect: 'confetti', reactions: [['ola', 'clap'], ['zosia', 'clap']] }],
    ['kuba', 1, '17:12', text('Pierwszy raz od marca przeżyjesz zjazd z Kopca.'), { reply: 13, reactions: [['mati', 'haha']] }],
    ['zosia', 1, '17:30', {
      type: 'poll', topic: 'where', question: null, many: true, closedAt: null,
      options: [option(1, { venue: 'hortensja' }), option(2, { venue: 'galgan' }), option(3, { venue: 'siorb' }), option(4, { text: 'U Matiego, byle nie w piwnicy' })],
      votes: [vote('zosia', 2), vote('ola', 1, 2), vote('kuba', 3)],
    }],
    ['first', 1, '17:42', text('Jestem za lodami, nawet jak będzie padać.'), { reactions: [['zosia', 'heart']] }],
    ['kuba', 1, '17:50', { type: 'draw', what: 'people', ids: (['mati', 'zosia', 'kuba', 'first', 'ola'] as const).map(idOf), winner: idOf('ola') }],
    ['ola', 1, '17:52', text('Rezerwuję ja? Ten los ma do mnie jakąś sprawę.'), { reply: 17, reactions: [['kuba', 'haha']] }],
    ['kuba', 1, '17:53', { type: 'sticker', key: 'hungry', venueId: null }],
    ['zosia', 1, '18:20', text('I to jest podejście. Reszta niech bierze przykład.'), { reply: 16 }],
  ];
  const ola: Line[] = [
    ['ola', 3, '18:04', { type: 'here', venueId: venueId('zarko'), point: null, until: iso(at(2, '18:04')) }],
    ['ola', 3, '18:05', text('Piec grzeje, pizza w drodze. Masz pięć minut, żeby mi doradzić.')],
    ['first', 3, '18:07', text('Ta z salami i miodem. Brzmi dziwnie, działa.'), { reply: 2, reactions: [['ola', 'yes']] }],
    ['ola', 3, '18:31', { type: 'photo', photo: samplePhoto('pizza-2'), text: 'Cofam wszystko, co kiedykolwiek mówiłam o miodzie.' }, { reactions: [['first', 'heart']] }],
    ['ola', 2, '20:14', { type: 'plan', planId: 'pl-ola-niedziela' }],
    ['ola', 2, '20:15', text('Ułożyłam nam niedzielę. Zero biegania, za to dużo siedzenia.'), { editedAfterMin: 2, reactions: [['first', 'clap']] }],
    ['first', 2, '20:20', { type: 'draw', what: 'venues', ids: [venueId('galgan'), venueId('hortensja'), venueId('wieloryb')], winner: venueId('hortensja') }],
    ['ola', 2, '20:22', { type: 'removed', by: 'author' }],
    ['ola', 2, '20:23', { type: 'venue', venueId: venueId('hortensja') }],
    ['ola', 1, '19:38', { type: 'here', venueId: null, point: FOOTBRIDGE, until: iso(at(0, '19:38')) }],
    ['ola', 1, '19:39', text('Stoję w połowie kładki i mrozi mi nos. Kto wymyślił spacery w tę pogodę?')],
    ['first', 1, '19:41', { type: 'sticker', key: 'coming', venueId: null }, { reactions: [['ola', 'heart']] }],
    ['ola', 1, '21:46', { type: 'sticker', key: null, venueId: venueId('wieloryb') }],
    ['ola', 1, '21:47', text('Dobrze było. Następnym razem idziemy tam, gdzie mają kanapę.')],
  ];
  const zosia: Line[] = [
    ['zosia', 6, '15:02', { type: 'voice', voice: SAMPLE_VOICE }],
    ['zosia', 6, '15:03', text('Sąsiad za ścianą ćwiczy od godziny. Zaczynam mu kibicować.'), { reactions: [['first', 'haha']] }],
    ['first', 6, '15:10', text('W połowie się pomylił i poszedł dalej. Szanuję.'), { reply: 1 }],
    ['zosia', 5, '08:05', text('Jestem w Kromusiu i mam ostatnią bułkę z cynamonem. Nie mów Matiemu.'), { effect: 'whisper', reactions: [['first', 'wow']] }],
    ['zosia', 5, '08:09', {
      type: 'poll', topic: 'when', question: null, many: true, closedAt: null, options: [option(1, { at: day(saturday, '12:00') }), option(2, { at: day(sunday, '16:00') })], votes: [vote('zosia', 1, 2), vote('first', 2)],
    }],
    ['first', 5, '08:30', { type: 'sticker', key: 'thanks', venueId: null }],
  ];
  // Somebody is somewhere right now, in a place that never closes: otherwise the map of friends would never have anything on it.
  const said = toLocal(now - 40 * MINUTE);
  if (said.date === today) zosia.push(['zosia', 0, said.time, { type: 'here', venueId: venueId('siorb'), point: null, until: iso(at(0, said.time) + TALK.hereKeepHours * HOUR) }]);

  const rows = (roomId: Id, lines: Line[]): RoomMessageRow[] => lines.map(([who, daysAgo, time, content, more], n) => ({
    id: `${roomId}-${n + 1}`, demo: true, roomId, no: n + 1, personId: idOf(who), at: iso(at(daysAgo, time)), key: null, content,
    replyId: more?.reply ? `${roomId}-${more.reply}` : null, effect: more?.effect ?? null, mentions: [],
    reactions: (more?.reactions ?? []).map(([by, key]) => ({ personId: idOf(by), key })),
    editedAt: more?.editedAfterMin ? iso(at(daysAgo, time) + more.editedAfterMin * MINUTE) : null,
  }));
  const head = (id: Id, lines: Line[], started: number, more: Partial<TalkRow>): TalkRow => ({
    id, demo: true, kind: 'pair', pair: null, name: '', code: null, sign: null, theme: null, picture: null, pinId: null, createdAt: iso(started), lastNo: lines.length, rev: lines.length, ...more,
  });
  const member = (roomId: Id, who: Who, joined: number, readNo: number, more: Partial<RoomMemberRow> = {}): RoomMemberRow =>
    ({ id: `${roomId}:${idOf(who)}`, demo: true, roomId, personId: idOf(who), owner: false, joinedAt: iso(joined), readNo, voteId: null, ...more });
  const crewStart = at(21, '18:02');
  const two = (id: Id, who: Who, started: number, mine: number, theirs: number) => [member(id, 'first', started, mine), member(id, who, started, theirs)];

  const plan: PlanRow = {
    id: 'pl-ola-niedziela', demo: true, personId: idOf('ola'), name: 'Niedziela z kanapą', shareCode: 'przykladowa-niedziela-oli', createdAt: iso(at(2, '20:10')),
    request: { date: sunday, from: '12:00', to: '18:00', moods: ['calm'], pace: 'slow', budgetGrosze: null, start: null, seed: 3 },
    stops: [{ type: 'venue', id: venueId('wieloryb') }, { type: 'spot', id: 'spot-kladka' }, { type: 'venue', id: venueId('hortensja') }],
  };
  return {
    plans: [plan],
    talks: [
      head('t-ekipa', crew, crewStart, { kind: 'crew', name: 'Zawsze głodni', code: 'ZAWSZE23', sign: 'pizza', theme: 'peach', pinId: 't-ekipa-2' }),
      head('t-ola', ola, at(3, '18:04'), { pair: 'p-first|p-ola', theme: 'rose' }),
      head('t-zosia', zosia, at(6, '15:02'), { pair: 'p-first|p-zosia' }),
    ],
    roomMembers: [
      member('t-ekipa', 'mati', crewStart, 19, { owner: true }),
      ...(['first', 'kuba', 'zosia'] as const).map((who) => member('t-ekipa', who, crewStart, who === 'zosia' ? 20 : who === 'first' ? 17 : 19)),
      member('t-ekipa', 'ola', at(20, '09:30'), 18, { fromNo: 5 }),
      ...two('t-ola', 'ola', at(3, '18:04'), 12, 14),
      ...two('t-zosia', 'zosia', at(6, '15:02'), zosia.length, zosia.length),
    ],
    roomMessages: [...rows('t-ekipa', crew), ...rows('t-ola', ola), ...rows('t-zosia', zosia)],
  };
}
