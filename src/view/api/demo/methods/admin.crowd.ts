/** „Kto i co”: what the admin sees of the answers people chose to give and of the counters of use. Only groups, and never a small one. */
import type { AdminCrowd, CrowdPart, InterestId, Town } from '../../contract';
import { CROWD, GOES_WITH, HEARD_FROM, INTERESTS, USAGE } from '../../../config/business';
import { forUsers, type Ctx, type Handlers } from '../context';
import { addDays, dateOf, workDayOf } from '../time';

/** Less than `CROWD.min` is not said, nothing at all is. */
const said = (count: number): number | null => (count > 0 && count < CROWD.min ? null : count);

/** Everybody gives one answer at most. `order` decides between groups of the same size. */
function part<K extends string>(answers: readonly (K | null | undefined)[], order: readonly K[]): CrowdPart<K> {
  const groups = order.map((key) => ({ key, people: said(answers.filter((one) => one === key).length) })).filter(({ people }) => people !== 0);
  const loud = groups.filter(({ people }) => people !== null);
  return {
    people: loud.reduce((sum, { people }) => sum + (people ?? 0), 0) || null,
    groups: [...loud.sort((a, b) => (b.people ?? 0) - (a.people ?? 0)), ...groups.filter(({ people }) => people === null)],
  };
}

function homes(towns: readonly Town[]): AdminCrowd['homes'] {
  const counted = new Map<string, { town: Town; people: number }>();
  for (const town of towns) counted.set(town.id, { town, people: (counted.get(town.id)?.people ?? 0) + 1 });
  const loud = [...counted.values()].filter(({ people }) => people >= CROWD.min).sort((a, b) => b.people - a.people || (a.town.id < b.town.id ? -1 : 1));
  return {
    people: loud.reduce((sum, { people }) => sum + people, 0) || null,
    groups: loud.slice(0, CROWD.towns).map(({ town: { id, name, country }, people }) => ({ town: { id, name, country }, people })),
    few: counted.size - loud.length,
  };
}

function crowd(ctx: Ctx): AdminCrowd {
  const people = ctx.db.all('people');
  const year = Number(dateOf(ctx.now).slice(0, 4));
  const bands = CROWD.ages.map(([, band]) => band);
  const bandOf = (born: number | null | undefined) => (born ? CROWD.ages.findLast(([from]) => year - born >= from)?.[1] : null);
  const likes = part(people.flatMap(({ interests }) => interests), (Object.keys(INTERESTS) as InterestId[]).sort());
  const since = addDays(workDayOf(ctx.now), 1 - CROWD.days);
  const lines = ctx.db.all('usage').filter(({ date }) => date >= since);
  const times = (at: string, act: string) => lines.filter((one) => one.at === at && one.act === act).reduce((sum, { n }) => sum + n, 0);
  const screens = USAGE.screens
    .map((screen) => ({ screen, opened: said(times(screen, 'open')), done: said(times(screen, 'done')), left: said(times(screen, 'left')) }))
    .filter(({ opened, done, left }) => opened !== 0 || done !== 0 || left !== 0);
  return {
    heardFrom: part(people.map(({ heardFrom }) => heardFrom), HEARD_FROM),
    ages: part(people.map(({ birthYear }) => bandOf(birthYear)), bands),
    likes: { ...likes, people: said(people.filter(({ interests }) => interests.length > 0).length) || null },
    goesWith: part(people.map(({ goesWith }) => goesWith), GOES_WITH),
    homes: homes(people.flatMap(({ home }) => home ?? [])),
    use: {
      screens: screens.sort((a, b) => (b.opened ?? -1) - (a.opened ?? -1)),
      steps: USAGE.steps.map((step) => ({ step, opened: said(times(step, 'open')) })).filter(({ opened }) => opened !== 0),
    },
  };
}

export const adminCrowd: Handlers = forUsers({ 'admin.crowd.get': crowd });
