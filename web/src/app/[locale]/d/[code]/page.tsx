import type { Metadata } from 'next';
import { pickText } from '@tapi/api/contract';
import { Lead, Note } from '@/components/Note';
import { links as copy } from '@/copy/links';
import { openInApp } from '@/lib/appLink';
import { webApp } from '@/lib/env';
import { attempt, data } from '@/lib/data';
import { calendarDay, count, money } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LinkParams } from '@/lib/page';
import s from '@/styles/site.module.css';
import v from '@/styles/venue.module.css';

export async function generateMetadata({ params }: LinkParams<'code'>): Promise<Metadata> {
  return pageMeta({ locale: await localeOf(params), path: '/d', title: 'TAPI', hidden: true });
}

export default async function PlanPage({ params }: LinkParams<'code'>) {
  const locale = await localeOf(params);
  const { code } = await params;
  const t = copy[locale];
  const answer = await attempt(data.read('plans.get', { shareCode: code }));
  if (!answer.ok) {
    const note = answer.code === 'not_found' || answer.code === 'invalid' ? t.unknownPlan : t.failed;
    return <Note tone="sky" {...note}><a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/')}>{t.home}</a></Note>;
  }
  const plan = answer.value;
  const { stops, walkM, costGrosze } = plan.draft;
  return (
    <article className={s.page}>
      <Lead title={fill(t.plan.title, { name: plan.name })} tone="lemon">
      <p className={s.lead}>
        {[
          calendarDay(plan.date, locale), fill(t.plan.by, { name: plan.author }),
          walkM > 0 && fill(t.plan.walk, { km: count(Math.max(0.1, Math.round(walkM / 100) / 10), locale) }),
          costGrosze > 0 && fill(t.plan.cost, { price: money(costGrosze, locale) }),
        ].filter(Boolean).join(' · ')}
      </p>
      {stops.length === 0 && <p>{t.plan.empty}</p>}
      <ol role="list">
        {stops.map((stop) => (
          <li key={`${stop.place.type}-${stop.place.id}`} className={v.menuItem}>
            <h2>{pickText(stop.place.name, locale)}</h2>
            <p className={v.price}>{stop.arrive}–{stop.leave}</p>
            {stop.place.address && <p className={`${v.wide}`}>{stop.place.address}</p>}
          </li>
        ))}
      </ol>
      <p className={s.row}>
        <a className={s.button} href={await openInApp('plan', code, locale)}>{t.open}</a>
        {!webApp && <a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/pobierz')}>{t.get}</a>}
      </p>
      <p>{t.plan.body}</p>
      </Lead>
    </article>
  );
}
