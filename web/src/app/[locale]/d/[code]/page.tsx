import type { Metadata } from 'next';
import { pickText } from '@tapi/api/contract';
import { Podpis } from '@/components/Czolo';
import { Lead, Note } from '@/components/Note';
import { Okno } from '@/components/Okno';
import { links as copy } from '@/copy/links';
import { getApp, openInApp } from '@/lib/appLink';
import { barwa } from '@/lib/barwa';
import { webApp } from '@/lib/env';
import { attempt, data } from '@/lib/data';
import { address, calendarDay, count, money } from '@/lib/format';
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
    return <Note {...note}><a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/')}>{t.home}</a></Note>;
  }
  const plan = answer.value;
  const { stops, walkM, costGrosze } = plan.draft;
  // Never two buttons to one page.
  const [app, get] = [await openInApp('plan', code, locale), getApp(locale)];
  return (
    <article className={s.page} {...barwa(232)}>
      <Lead title={fill(t.plan.title, { name: plan.name })}>
      <p className={s.lead}>
        {[
          calendarDay(plan.date, locale), fill(t.plan.by, { name: plan.author }),
          walkM > 0 && fill(t.plan.walk, { km: count(Math.max(0.1, Math.round(walkM / 100) / 10), locale) }),
          costGrosze > 0 && fill(t.plan.cost, { price: money(costGrosze, locale) }),
        ].filter(Boolean).join(' · ')}
      </p>
      <p className={s.row}>
        {app !== get && <a className={s.button} href={app}>{t.open}</a>}
        {!webApp && <a className={app === get ? s.button : `${s.button} ${s.quiet}`} href={get}>{t.get}</a>}
      </p>
      </Lead>
      {stops.length === 0 && <p>{t.plan.empty}</p>}
      <ol role="list" className={v.stops}>
        {stops.map((stop) => (
          <li key={`${stop.place.type}-${stop.place.id}`}>
            {stop.place.cover && <Okno photo={stop.place.cover} sizes="112px" />}
            <div>
              <p className={v.price}>{stop.arrive}–{stop.leave}</p>
              <h2>{pickText(stop.place.name, locale)}</h2>
              {stop.place.address && <p>{address(stop.place.address)}</p>}
              <Podpis photo={stop.place.cover} locale={locale} />
            </div>
          </li>
        ))}
      </ol>
      <p>{t.plan.body}</p>
    </article>
  );
}
