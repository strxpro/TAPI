/** Sample stories, time capsules and open groups. Every story is less than a day old whenever the app starts. */
import type { DateKey, Id, TalkTheme } from '../../contract';
import { CAPSULE, MOMENT } from '../../../config/business';
import type { CapsuleRow, CapsuleThingRow, GroupRow, MomentRow, RoomMemberRow, RoomMessageRow, TalkRow } from '../schema';
import type { BaseRows } from '../store';
import { DAY, HOUR, MINUTE, addDays, instant, iso } from '../time';
import { venueId, type Calendar } from './city';
import { samplePhoto, type SampleId } from './photos';
import { SAMPLE_VOICE } from './voice';

const FIRST: Id = 'p-first';
type Who = 'first' | 'ola' | 'kuba' | 'mati' | 'zosia';
const idOf = (who: Who): Id => (who === 'first' ? FIRST : `p-${who}`);

type SampleMoment = [who: Exclude<Who, 'first'>, time: string, what: SampleId | TalkTheme, text: string | null, venue?: string];
const COLOURS: ReadonlySet<string> = new Set<TalkTheme>(['mint', 'sky', 'lilac', 'rose', 'peach', 'lemon', 'sand', 'coral']);
const MOMENTS: SampleMoment[] = [
  ['zosia', '08:20', 'piekarnia-1', 'Ostatnia bułka z cynamonem. Znowu moja.', 'kromus'],
  ['mati', '12:30', 'sky', 'Rower umyty. Można znowu jechać w błoto.'],
  ['ola', '16:40', 'ogrod-2', 'Koc, kompot i ani jednego mejla.', 'hortensja'],
  ['ola', '19:05', 'lemon', 'Kto pierwszy napisze „idziemy”, ten wybiera miejsce.'],
  ['kuba', '21:15', 'ramen-1', 'Druga miska. Nie oceniaj.', 'siorb'],
];

type Put = [who: Who, daysAgo: number, time: string, content: CapsuleThingRow['content']];
const text = (words: string): CapsuleThingRow['content'] => ({ type: 'text', text: words });
const photo = (id: SampleId, words: string | null): CapsuleThingRow['content'] => ({ type: 'photo', photo: samplePhoto(id), text: words });
interface SampleCapsule {
  id: string;
  row: Pick<CapsuleRow, 'kind' | 'name' | 'theme'> & { venue?: string; onReturn?: true; talkId?: Id };
  /** Whoever looks after it stands first. */
  people: Who[];
  created: [daysAgo: number, time: string];
  sealed: [daysAgo: number, time: string] | null;
  opensOn: DateKey;
  opened?: [daysAgo: number, time: string];
  things: Put[];
}

function capsules(today: DateKey): SampleCapsule[] {
  const inYears = (created: number): DateKey => addDays(addDays(today, -created), 365 * CAPSULE.years);
  return [
    {
      // Waits for whoever looks first.
      id: 'cp-kolejka', row: { kind: 'crew', name: 'Trzydzieści minut w kolejce', theme: 'peach', venue: 'zarko', talkId: 't-ekipa' }, people: ['mati', 'first', 'kuba', 'zosia'], created: [19, '20:10'], sealed: [18, '21:00'],
      opensOn: today,
      things: [
        ['mati', 19, '20:12', photo('pizza-1', 'Kolejka miała trzydzieści minut, pizza trzy.')],
        ['kuba', 19, '20:15', text('Jeśli za jakiś czas znowu tu stoimy, to znaczy, że nic nas nie nauczyło. I dobrze.')],
        ['first', 19, '20:31', text('Zapamiętać: następnym razem bierzemy dwie.')],
        ['zosia', 18, '09:05', { type: 'voice', voice: SAMPLE_VOICE }],
      ],
    },
    {
      id: 'cp-ola', row: { kind: 'pair', name: 'List do nas', theme: 'rose' }, people: ['ola', 'first'], created: [8, '22:00'], sealed: [6, '19:30'], opensOn: addDays(today, 12),
      things: [['ola', 8, '22:05', text('Ciekawe, czy dalej mówimy, że zaczniemy biegać od poniedziałku.')], ['first', 7, '08:10', text('Od poniedziałku.')]],
    },
    {
      id: 'cp-lody', row: { kind: 'pair', name: 'Smak-niespodzianka', theme: 'mint', venue: 'galgan', onReturn: true }, people: ['zosia', 'first'], created: [2, '16:00'], sealed: [1, '17:00'], opensOn: inYears(2),
      things: [['zosia', 2, '16:04', text('Zakład: do następnego razu nikt nie zgadnie, co to był za smak.')], ['first', 2, '16:20', photo('lody-1', 'Obstawiam ogórka z limonką.')]],
    },
    {
      // Still open: there is time to put something in.
      id: 'cp-rok', row: { kind: 'crew', name: 'Za rok o tej porze', theme: 'lilac', talkId: 't-ekipa' }, people: ['kuba', 'mati', 'first', 'zosia', 'ola'], created: [4, '18:30'], sealed: null, opensOn: addDays(today, 361),
      things: [['kuba', 4, '18:34', text('Przepowiadam: jemy to samo i dalej narzekamy na schody.')], ['mati', 3, '20:40', photo('miasto-wisla', 'Tędy jeździłem przez cały rok.')]],
    },
    {
      id: 'cp-pierwsza', row: { kind: 'solo', name: 'Ja sprzed miesiąca', theme: 'sky', venue: 'kromus' }, people: ['first'], created: [32, '09:00'], sealed: [32, '09:06'], opensOn: addDays(today, -3), opened: [3, '18:20'],
      things: [['first', 32, '09:02', photo('kawiarnia-1', 'Pierwsza kawa z TAPI.')], ['first', 32, '09:05', text('Cel na miesiąc: pięć nowych miejsc. Zobaczymy.')]],
    },
  ];
}

interface SampleGroup { id: Id; name: string; sign: TalkRow['sign']; theme: TalkTheme; topic: GroupRow['topic']; about: string; people: string[]; days: number }
/** Led by sample people nobody here is friends with. The first of `people` leads. */
const GROUPS: SampleGroup[] = [
  { id: 'gr-kawa', name: 'Kawa przed dziewiątą', sign: 'cup', theme: 'sand', topic: 'coffee', about: 'Co wtorek inna kawiarnia. Kto ziewa, ten ma zniżkę na rozmowę.', people: ['tytus', 'hortek', 'pelagia', 'lucjan', 'zenobia', 'eulalia'], days: 38 },
  { id: 'gr-planszowki', name: 'Planszówki po pracy', sign: 'dice', theme: 'lilac', topic: 'games', about: 'Środy po osiemnastej. Zasady tłumaczymy dwa razy i bez wzdychania.', people: ['hortek', 'bronka', 'gustaw', 'eulalia', 'tytus'], days: 45 },
  { id: 'gr-ksiazki', name: 'Książka i herbata', sign: 'cat', theme: 'mint', topic: 'books', about: 'Raz w miesiącu jedna książka. Można przyjść bez doczytania.', people: ['zenobia', 'eulalia', 'bronka', 'pelagia'], days: 29 },
  { id: 'gr-wisla', name: 'Truchtem nad Wisłą', sign: 'sun', theme: 'coral', topic: 'sport', about: 'Sobota rano, tempo rozmowy. Nikt nie zostaje z tyłu.', people: ['pelagia', 'lucjan', 'zenobia'], days: 21 },
  { id: 'gr-wloski', name: 'Włoski przy stole', sign: 'pizza', theme: 'lemon', topic: 'languages', about: 'Mówimy po włosku, dopóki nie przyniosą jedzenia.', people: ['lucjan', 'gustaw', 'bronka'], days: 16 },
];

export function socialSeed({ now, today }: Calendar): BaseRows {
  const at = (daysAgo: number, time: string): number => instant(addDays(today, -daysAgo), time);
  const moments = MOMENTS.map(([who, time, what, words, venue]): MomentRow => {
    // The last time it was this hour: always one of each, never older than a day, and after a day it is a new one.
    const days = at(0, time) <= now - 10 * MINUTE ? 0 : 1;
    const made = at(days, time);
    const colour = COLOURS.has(what);
    return {
      id: `mo-${who}-${time.replace(':', '')}-${addDays(today, -days)}`, demo: true, personId: idOf(who), photo: colour ? null : samplePhoto(what as SampleId), theme: colour ? (what as TalkTheme) : null, text: words,
      venueId: venue ? venueId(venue) : null, at: iso(made), until: iso(made + MOMENT.hours * HOUR), hiddenFrom: [], removedAt: null,
    };
  });

  const made = capsules(today);
  const heads: TalkRow[] = GROUPS.map(({ id, name, sign, theme, days }) =>
    ({ id, demo: true, kind: 'crew', pair: null, name, code: null, sign, theme, picture: null, pinId: null, createdAt: iso(at(days, '18:00')), lastNo: 1, rev: 1 }));
  return {
    moments,
    capsules: made.map(({ id, row: { venue, ...row }, created, sealed, opensOn, opened }): CapsuleRow => {
      const start = at(...created);
      const opensAt = instant(opensOn, '00:00');
      return {
        id, demo: true, ...row, venueId: venue ? venueId(venue) : null, talkId: row.talkId ?? null, onReturn: row.onReturn ?? false, opensOn, opensAt: iso(opensAt), closesAt: iso(Math.min(start + CAPSULE.fillDays * DAY, opensAt)),
        createdAt: iso(start), sealedAt: sealed && iso(at(...sealed)), openedAt: opened ? iso(at(...opened)) : null, told: opened ? [FIRST] : [],
      };
    }),
    capsulePeople: made.flatMap(({ id, people, created }) =>
      people.map((who, n) => ({ id: `${id}:${idOf(who)}`, demo: true as const, capsuleId: id, personId: idOf(who), owner: n === 0, joinedAt: iso(at(...created)) }))),
    capsuleThings: made.flatMap(({ id, things }) =>
      things.map(([who, days, time, content], n) => ({ id: `${id}-${n + 1}`, demo: true as const, capsuleId: id, personId: idOf(who), at: iso(at(days, time)), content }))),
    talks: heads,
    groups: GROUPS.map(({ id, topic, about, days }): GroupRow => ({ id, demo: true, topic, about, at: iso(at(days, '18:10')) })),
    roomMembers: GROUPS.flatMap(({ id, people, days }) => people.map((who, n): RoomMemberRow =>
      ({ id: `${id}:p-${who}`, demo: true, roomId: id, personId: `p-${who}`, owner: n === 0, joinedAt: iso(at(days, '18:00') + n * HOUR), readNo: 1, voteId: null }))),
    roomMessages: GROUPS.map(({ id, people, days }): RoomMessageRow =>
      ({ id: `${id}-1`, demo: true, roomId: id, no: 1, personId: `p-${people[0]}`, at: iso(at(days, '18:00')), key: null, content: { type: 'info', info: 'created', venueId: null } })),
  };
}
