/**
 * What somebody means by „kolacja we dwoje do 150 zł, bez mięsa”. Counted on the phone, from a list of words in three
 * languages: no AI, no network, the same answer every time. `marks` are the pieces that were understood, so the screen can
 * show them and nobody has to guess what went through.
 */
import type { Currency, DateKey, InterestId, Mood, Pace, PlanWho, VenueTrait } from '../../api/contract';

export type Part = 'morning' | 'afternoon' | 'evening' | 'day';
export interface Understood {
  /** Whole złoty or euro. `null` = „bez limitu”. Missing = nothing was said. */
  sum?: number | null;
  /** The money that was named with it. */
  coin?: Currency;
  /** „Na osobę” or „razem”. Missing = nothing was said. */
  each?: boolean;
  who?: PlanWho;
  people?: number;
  date?: DateKey;
  days?: number;
  hours?: number;
  part?: Part;
  /** Minutes from midnight. */
  from?: number;
  pace?: Pace;
  moods: Mood[];
  interests: InterestId[];
  traits: VenueTrait[];
  marks: { from: number; to: number }[];
}

type Take = (found: RegExpExecArray, out: Understood, today: DateKey) => boolean | void;
/** Whole words only. Without a look behind: phones before iOS 16.4 do not know it. */
const rule = (body: string, take: Take) => ({ find: new RegExp(`(^|[^\\p{L}\\d])(${body})(?![\\p{L}\\d])`, 'giu'), take });
const into = <T>(list: T[], ...more: T[]) => more.forEach((one) => list.includes(one) || list.push(one));

const NUMBERS: Record<string, number> = {
  jedną: 1, jeden: 1, one: 1, un: 1, una: 1, dwa: 2, dwie: 2, two: 2, due: 2, trzy: 3, three: 3, tre: 3, cztery: 4, four: 4, quattro: 4, pięć: 5, piec: 5, five: 5, cinque: 5, sześć: 6, szesc: 6, six: 6, sei: 6,
};
const NUM = `\\d+|${Object.keys(NUMBERS).join('|')}`;
const num = (text: string | undefined): number => (text ? (NUMBERS[text.toLowerCase()] ?? Number(text.replace(',', '.'))) : NaN);
const plus = (date: DateKey, days: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** 0 = Sunday. The next one, today counts. */
const next = (today: DateKey, weekday: number): DateKey => plus(today, (weekday - new Date(`${today}T12:00:00Z`).getUTCDay() + 7) % 7);

const WEEK: readonly [string, number][] = [
  ['poniedzia[łl]\\p{L}*|monday|luned[iì]', 1], ['wtor\\p{L}*|tuesday|marted[iì]', 2], ['[śs]rod[aęey]|wednesday|mercoled[iì]', 3], ['czwart\\p{L}*|thursday|gioved[iì]', 4],
  ['pi[ąa]t\\p{L}*|friday|venerd[iì]', 5], ['sobot\\p{L}*|saturday|sabato', 6], ['niedziel\\p{L}*|sunday|domenica', 0],
];
const crew = (n: number, out: Understood) => {
  out.people = Math.min(30, Math.max(1, n));
  if (out.who !== 'kids') out.who = n === 1 ? 'solo' : n === 2 ? 'pair' : 'crew';
};
const likes = (moods: readonly Mood[], interests: readonly InterestId[] = [], part?: Part): Take => (_, out) => {
  into(out.moods, ...moods);
  into(out.interests, ...interests);
  if (part) out.part ??= part;
};
const has = (...traits: VenueTrait[]): Take => (_, out) => into(out.traits, ...traits);

const EACH = '(?:na|od|za)\\s+(?:osob[ęe]|osoby|g[łl]ow[ęe])|per person|each|a testa|a persona';
const ALL = '(?:na|za)\\s+wszystk\\p{L}*|razem|[łl][ąa]cznie|na (?:dwoje|dw[óo]ch)|in total|altogether|in tutto|in totale';

const RULES = [
  rule(`(?:(?:do|za|max\\.?|up to|under|fino a|massimo|entro)\\s+)?(\\d+)(?:[.,]\\d{1,2})?\\s*(z[łl]|z[łl]ot\\p{L}*|pln|€|eur|euro)`, (found, out) => { out.sum = num(found[3]); out.coin = /^[zp]/i.test(found[4]!) ? 'PLN' : 'EUR'; }),
  rule('€\\s*(\\d+)', (found, out) => { out.sum = num(found[3]); out.coin = 'EUR'; }),
  rule('(?:do\\s+)?st[óo]w(?:k\\p{L}*|y|[ęe])', (_, out) => void (out.sum ??= 100)),
  rule('bez limitu|no limit|senza limite', (_, out) => void (out.sum = null)),
  // „do 150”, without a word for the money. Up to 24 it is an hour.
  rule('(?:do|under|up to|fino a|entro)\\s+(\\d{2,4})', (found, out) => (num(found[3]) > 24 && out.sum === undefined ? void (out.sum = num(found[3])) : false)),
  rule('(?:jak )?(?:naj)?tani\\p{L}*|taniej|niedrog\\p{L}*|cheap(?:ly|est)?|economic\\p{L}*', (_, out) => void (out.sum ??= -1)),
  rule(EACH, (_, out) => void (out.each = true)),
  rule(ALL, (_, out) => void (out.each = false)),

  rule('z dzie[ćc]\\p{L}*|z dzieckiem|z c[óo]rk\\p{L}*|z synem|rodzin\\p{L}*|(?:with (?:the |my )?)?(?:kids|children)|family|(?:con i )?bambin\\p{L}|famiglia', (_, out) => void (out.who = 'kids')),
  rule('we dw(?:oje|[óo]jk[ęe])|z (?:dziewczyn[ąa]|ch[łl]opakiem|[żz]on[ąa]|m[ęe][żz]em|narzeczon\\p{L}*|partner\\p{L}*)|randk\\p{L}*|for two|(?:a )?date(?: night)?|couple|in due|appuntamento|coppia', (_, out) => void (out.who ??= 'pair')),
  rule('(?:z )?ekip\\p{L}*|(?:ze )?znajomymi|z (?:kolegami|kole[żz]ankami|przyjaci[óo][łl]mi|paczk[ąa])|(?:with )?friends|(?:con (?:gli )?)?amici', (_, out) => void (out.who ??= 'crew')),
  rule('sama?|solo|w pojedynk[ęe]|alone|by myself|da sol[oa]', (_, out) => void (out.who ??= 'solo')),
  rule(`(?:dla )?(${NUM})\\s*(?:os[óo]b\\p{L}*|ludzi|people|persone)`, (found, out) => crew(num(found[3]), out)),
  rule('w (?:tr[óo]jk|czw[óo]rk|pi[ąa]tk)[ęe]', (found, out) => crew(/tr/i.test(found[2]!) ? 3 : /cz/i.test(found[2]!) ? 4 : 5, out)),

  rule('tonight|stasera', (_, out, today) => { out.date = today; out.part = 'evening'; }),
  rule('dzi[śs]|dzisiaj|today|oggi', (_, out, today) => void (out.date = today)),
  rule('pojutrze|dopodomani', (_, out, today) => void (out.date = plus(today, 2))),
  rule('jutro|tomorrow|domani', (_, out, today) => void (out.date ??= plus(today, 1))),
  rule('(?:na )?weekend\\p{L}*|(?:nel )?fine settimana', (_, out, today) => { out.date = next(today, 6); out.days ??= 2; }),
  ...WEEK.map(([name, day]) => rule(`(?:we? )?(?:${name})`, (_, out, today) => void (out.date ??= next(today, day)))),
  rule('ca[łl]y dzie[ńn]|(?:all|whole) day|tutto il giorno', (_, out) => void (out.part = 'day')),
  rule('po ?po[łl]udni\\p{L}*|afternoon|pomeriggio', (_, out) => void (out.part = 'afternoon')),
  rule('z? ?rana|rano|poran\\p{L}*|morning|mattina', (_, out) => void (out.part ??= 'morning')),
  rule('wiecz[óo]r\\p{L}*|w nocy|noc|evening|night|sera|notte', (_, out) => void (out.part = 'evening')),
  rule('(?:od|o|from|at|dalle|alle)\\s+(\\d{1,2})(?::(\\d{2}))?\\s*(pm|am)?', (found, out) => {
    const hour = num(found[3]) + (found[5]?.toLowerCase() === 'pm' && num(found[3]) < 12 ? 12 : 0);
    if (!(hour < 24)) return false;
    out.from = hour * 60 + Math.min(59, num(found[4]) || 0);
  }),
  rule(`(?:na )?(${NUM})\\s*(?:godz\\p{L}*\\.?|h|hours?|ore|ora)`, (found, out) => void (out.hours = num(found[3]))),
  rule(`(?:na )?(${NUM})\\s*(?:dni|dzie[ńn]|days?|giorn[oi])`, (found, out) => void (out.days = num(found[3]))),

  rule('[śs]niadani\\p{L}*|breakfast|colazione', likes(['foodie'], ['breakfast'], 'morning')),
  rule('kolacj\\p{L}*|dinner|cena', likes(['foodie'], ['dinner'], 'evening')),
  rule('obiad\\p{L}*|lunch|pranzo', likes(['foodie'], ['dinner'], 'afternoon')),
  rule('(?:co[śs] )?(?:dobre(?:go)? )?zje[śs][ćc]|jedzeni\\p{L}*|g[łl]odn\\p{L}*|food|eat|hungry|mangiare|fame', likes(['foodie'])),
  rule('pizz\\p{L}*', likes(['foodie'], ['pizza'])),
  rule('burger\\p{L}*|street food|kebab\\p{L}*', likes(['foodie'], ['street_food'])),
  rule('kaw(?:a|[ęe]|y|iarni\\p{L}*)|coffee|caff[èe]', likes(['calm'], ['coffee'])),
  rule('s[łl]odk\\p{L}*|ciast\\p{L}*|deser\\p{L}*|tort\\p{L}*|cakes?|desserts?|dolc[ei]', likes(['foodie'], ['sweets'])),
  rule('lod(?:y|[óo]w|zi\\p{L}*)|ice cream|gelat\\p{L}*', likes(['foodie'], ['ice_cream'])),
  rule('muze\\p{L}*|kultur\\p{L}*|wystaw\\p{L}*|galeri\\p{L}*|sztuk\\p{L}*|museums?|art|galler\\p{L}*|culture|cultura|mostr[ae]|arte', likes(['culture'], ['art'])),
  rule('zabyt\\p{L}*|zwiedz\\p{L}*|sights?|sightseeing|monument\\p{L}*|visitare', likes(['culture'], ['sights'])),
  rule('kin(?:o|a|ie)|film\\p{L}*|cinema|movies?', likes(['culture'], ['cinema'])),
  rule('koncer\\p{L}*|jazz\\p{L}*|muzyk\\p{L}*|(?:live )?music|concert\\p{L}*|musica', likes(['party'], ['live_music'])),
  rule('imprez\\p{L}*|(?:po)?ta[ńn]c\\p{L}*|klub\\p{L}*|party|danc\\p{L}*|club\\p{L}*|festa|ballare|discoteca', likes(['party'], ['clubs'], 'evening')),
  rule('drink\\p{L}*|koktajl\\p{L}*|piw\\p{L}*|win(?:o|a|em)|beers?|wine|cocktails?|aperitivo|birra|vino', likes(['party'], ['drinks'])),
  rule('winyl\\p{L}*|vinyl|vinili?', likes(['calm'], ['vinyl'])),
  rule('ksi[ąa][żz]k\\p{L}*|ksi[ęe]garni\\p{L}*|books?|libr[io]', likes(['calm'], ['books'])),
  rule('targ\\p{L}{0,2}|markets?|mercatin[oi]', likes(['foodie'], ['markets'])),
  rule('romantyczn\\p{L}*|romantic\\p{L}*', likes(['romantic'], ['dates'])),
  rule('spokojn\\p{L}*|leniw\\p{L}*|relaks\\p{L}*|chill\\p{L}*|calm|quiet|lazy|relax\\p{L}*|tranquill\\p{L}*', (_, out) => { into(out.moods, 'calm'); out.pace ??= 'slow'; }),
  rule('spacer\\p{L}*|na (?:powietrzu|dworze|zewn[ąa]trz)|park(?:u|i|iem)?|natur\\p{L}*|walk\\p{L}*|outdoors?|outside|passeggiat\\p{L}*|all.aperto', likes(['outdoors'])),

  rule('bez mi[ęe]sa|weg(?:e|a[ńn]\\p{L}*|etaria[ńn]\\p{L}*)|ro[śs]linn\\p{L}*|vegan\\p{L}*|vegetarian\\p{L}*|plant[- ]based|no meat|senza carne', has('plant_based')),
  rule('bez glutenu|bezglutenow\\p{L}*|gluten[- ]free|senza glutine', has('gluten_free')),
  rule('z (?:psem|psami)|(?:with )?(?:a |my |our )?dogs?|(?:con|col) (?:il )?cane', has('dogs')),
  rule('(?:z )?widok\\p{L}*|(?:with a )?view|(?:con )?vista', has('view')),
  rule('(?:w |z )?ogr[óo]d\\p{L}*|garden|giardino', has('garden')),
  rule('bez alkoholu|alcohol[- ]free|analcolic\\p{L}*', has('alcohol_free')),
  rule('plansz[óo]wk\\p{L}*|board games?|giochi da tavolo', has('board_games')),
  rule('bez schod[óo]w|w[óo]zek|w[óo]zkiem|step[- ]free|wheelchair|senza gradini', has('step_free')),

  rule('bez po[śs]piechu|powoli|slowly|con calma', (_, out) => void (out.pace = 'slow')),
  rule('intensywn\\p{L}*|jak najwi[ęe]cej|packed|as much as possible|intens\\p{L}*', (_, out) => void (out.pace = 'fast')),
];

export function understand(text: string, today: DateKey): Understood {
  const out: Understood = { moods: [], interests: [], traits: [], marks: [] };
  for (const { find, take } of RULES) {
    find.lastIndex = 0;
    for (let found = find.exec(text); found; found = find.exec(text)) {
      const from = found.index + found[1]!.length;
      const to = from + found[2]!.length;
      // What one rule has read, the next one leaves alone: „do 150 zł” is not „do 15”.
      if (!out.marks.some((mark) => from < mark.to && to > mark.from) && take(found, out, today) !== false) out.marks.push({ from, to });
      find.lastIndex = Math.max(to, find.lastIndex - 1);
    }
  }
  // „Kolacja we dwoje”: two people like it warm, unless they have said what they want.
  if (out.who === 'pair' && out.moods.length < 2) into(out.moods, 'romantic');
  if (out.who === 'kids') {
    into(out.traits, 'kids');
    out.moods = out.moods.filter((mood) => mood !== 'party');
  }
  // „Kolacja o 8”, „o 7 wieczorem”: nobody means the morning.
  if (out.from !== undefined && out.from < 12 * 60 && (out.part === 'evening' || out.part === 'afternoon')) out.from += 12 * 60;
  out.marks.sort((a, b) => a.from - b.from);
  return out;
}

/** The text in pieces, for a layer under the letters. */
export function pieces(text: string, marks: Understood['marks']): { text: string; hit: boolean }[] {
  const all: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (const { from, to } of marks) {
    if (from > at) all.push({ text: text.slice(at, from), hit: false });
    all.push({ text: text.slice(from, to), hit: true });
    at = to;
  }
  if (at < text.length) all.push({ text: text.slice(at), hit: false });
  return all;
}
