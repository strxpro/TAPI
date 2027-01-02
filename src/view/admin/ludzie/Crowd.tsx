/** „Kto i co”: what people said about themselves and what they use, in groups, each with one sentence worked out from its numbers. */
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useQuery } from '../../api';
import type { AdminCrowd, CrowdPart } from '../../api/contract';
import { Part } from '../../biz/dzis/Sun';
import { CROWD, INTERESTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Segments, TextButton, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Desk, Note } from '../parts';
import { first, stop } from './says';
import { copy } from './crowdCopy';
import { Trouble } from './shared';
import './ludzie.css';

type Which = 'who' | 'what';
/** So many rows before „Pokaż wszystko”. */
const TOP = 5;

interface Row {
  key: string;
  name: string;
  /** What the bar and the big figure say; `null` = too few. */
  share: number | null;
  sub: string;
}

export default function Crowd({ entryKey }: ScreenProps<'admin.crowd'>) {
  const t = useT(copy);
  const query = useQuery('admin.crowd.get');
  const [which, setWhich] = useState<Which>('who');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const crowd = query.data;
  return (
    <Desk
      name={t('title')}
      onClose={() => router.back()}
      scrollRef={box}
      className="lu-crowd"
      top={query.status === 'error' ? <div className="su-card"><Trouble error={query.error} onAgain={query.refetch} height={330} /></div>
        : crowd ? <Segments<Which> label={t('which')} value={which} onChange={setWhich} options={[{ id: 'who', name: t('who') }, { id: 'what', name: t('what') }]} /> : <Wait blocks={[1, 2]} />}
    >
      {crowd ? which === 'who' ? <Who crowd={crowd} /> : <What use={crowd.use} /> : null}
    </Desk>
  );
}

function Who({ crowd }: { crowd: AdminCrowd }) {
  const t = useT(copy);
  const f = useFormat();
  const rows = <K extends string>({ people, groups }: CrowdPart<K>, nameOf: (key: K) => string): Row[] =>
    groups.map(({ key, people: some }) => ({ key, name: nameOf(key), share: some !== null && people ? some / people : null, sub: some === null ? t('few') : t('people', { count: some }) }));
  /** One sentence out of the numbers; `say` gets the biggest group, `tie` the two that are equal. */
  const says = <K extends string>(part: CrowdPart<K>, say: (key: K, percent: string) => string, tie: (one: K, two: K, percent: string) => string): string => {
    const top = first(part);
    if (!top) return part.groups.length ? t('fewAll') : t('nothing');
    const percent = f.percent(top.share);
    const [one, two] = top.keys;
    return two === undefined ? say(one, percent) : tie(one, two, percent);
  };
  const like = (id: keyof typeof INTERESTS) => f.pick(INTERESTS[id].name);
  const { heardFrom, ages, likes, goesWith, homes } = crowd;
  const [home] = homes.groups;
  return (
    <>
      <Answers title={t('heard')} hue={355} rows={rows(heardFrom, (key) => t(key))}
        says={says(heardFrom, (key, percent) => t('heardSays', { from: t(`from_${key}`), percent }), (one, two, percent) => t('heardTie', { from: t(`from_${one}`), also: t(`from_${two}`), percent }))} />
      <Answers title={t('ages')} hue={37} rows={rows(ages, (band) => t('age', { band }))}
        says={says(ages, (band, percent) => t('ageSays', { band, percent }), (band, also, percent) => t('ageTie', { band, also, percent }))} />
      <Answers title={t('likes')} hue={92} rows={rows(likes, like)}
        says={says(likes, (key, percent) => t('likeSays', { name: like(key), percent }), (one, two, percent) => t('likeTie', { name: like(one), also: like(two), percent }))} />
      <Answers title={t('goes')} hue={300} rows={rows(goesWith, (key) => t(`goes_${key}`))}
        says={says(goesWith, (key, percent) => t('goesSays', { with: t(`with_${key}`), percent }), (one, two, percent) => t('goesTie', { with: t(`with_${one}`), also: t(`with_${two}`), percent }))} />
      <Answers title={t('homes')} hue={218} rows={homes.groups.map(({ town, people }) => ({ key: town.id, name: f.pick(town.name), share: people / (homes.people ?? people), sub: t('people', { count: people }) }))}
        says={home ? t('homeSays', { name: f.pick(home.town.name), percent: f.percent(home.people / (homes.people ?? home.people)) }) : homes.few ? t('fewAll') : t('nothing')}>
        {home && homes.few ? <Note>{t('homeFew', { count: homes.few })}</Note> : null}
      </Answers>
      <Note>{t('rule', { min: String(CROWD.min) })}</Note>
    </>
  );
}

function What({ use: { screens, steps } }: { use: AdminCrowd['use'] }) {
  const t = useT(copy);
  const f = useFormat();
  const opened = screens.reduce((sum, one) => sum + (one.opened ?? 0), 0);
  const left = screens.filter((one) => one.left !== 0).sort((a, b) => (b.left ?? -1) - (a.left ?? -1));
  const gone = left.reduce((sum, one) => sum + (one.left ?? 0), 0);
  const top = Math.max(1, ...steps.map((one) => one.opened ?? 0));
  const worst = stop(steps);
  const [most] = screens;
  const [last] = left;
  return (
    <>
      <Answers title={t('used')} hue={268} says={most?.opened ? t('usedSays', { name: t(`on_${most.screen}`), percent: f.percent(most.opened / opened) }) : t('fewAll')}
        rows={screens.filter((one) => one.opened !== 0).map((one) => ({
          key: one.screen, name: t(`on_${one.screen}`), share: one.opened === null ? null : one.opened / opened,
          sub: one.opened === null ? t('fewTimes') : [t('opened', { count: one.opened }), one.done ? t('done', { count: one.done }) : ''].filter(Boolean).join(', '),
        }))} />
      <Answers title={t('stops')} hue={14} all says={steps.every((one) => one.opened === null) ? t('fewAll') : worst ? t('stopSays', { step: t(`step_${worst.step}`), percent: f.percent(worst.on) }) : t('stopNone')}
        rows={steps.map((one) => ({ key: one.step, name: t(`step_${one.step}`), share: one.opened === null ? null : one.opened / top, sub: one.opened === null ? t('fewTimes') : t('opened', { count: one.opened }) }))} />
      <Answers title={t('left')} hue={330} says={last?.left ? t('leftSays', { name: t(`on_${last.screen}`), percent: f.percent(last.left / gone) }) : t('fewAll')}
        rows={left.map((one) => ({ key: one.screen, name: t(`on_${one.screen}`), share: one.left === null ? null : one.left / gone, sub: one.left === null ? t('fewTimes') : f.number(one.left) }))} />
      <Note>{t('ruleUse', { days: String(CROWD.days) })}</Note>
    </>
  );
}

/** A question, what its numbers say, and the numbers. The bars are as long as the biggest of them is big. */
function Answers({ title, says, rows, hue, all = false, children }: { title: string; says: string; rows: readonly Row[]; hue: number; all?: boolean; children?: ReactNode }) {
  const t = useT(copy);
  const f = useFormat();
  const [open, setOpen] = useState(all);
  const most = Math.max(0.01, ...rows.map(({ share }) => share ?? 0));
  const shown = open ? rows : rows.slice(0, TOP);
  return (
    <Part title={title}>
      <p className="lu-says">{says}</p>
      {shown.length ? (
        <ol className="ap-bars" {...barwa(hue)}>
          {shown.map(({ key, name, share, sub }) => (
            <li key={key} style={{ '--part': (share ?? 0) / most } as CSSProperties}>
              <b>{name}</b>{share === null ? null : <strong>{f.percent(share)}</strong>}
              <small>{sub}</small>
            </li>
          ))}
        </ol>
      ) : null}
      {children}
      {!all && rows.length > TOP ? <TextButton onPress={() => setOpen(!open)}>{t(open ? 'less' : 'all')}</TextButton> : null}
    </Part>
  );
}
