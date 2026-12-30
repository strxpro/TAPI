import { pickText, type Locale, type MenuSection, type VenueDetail } from '@tapi/api/contract';
import { venue as copy } from '@/copy/venue';
import { money } from '@/lib/format';
import m from '@/styles/home.module.css';
import { Word } from './Word';

/** What the page of the stand shows on a real phone, in small. A picture: the words stand beside it. */
export function Phone({ venue, menu, tone, locale }: { venue: VenueDetail | null; menu: MenuSection[]; tone: string; locale: Locale }) {
  const dishes = menu.flatMap((section) => section.items).filter((item) => item.available && item.priceGrosze !== null).slice(0, 4);
  return (
    <div className={m.glass} data-tone="active">
      <span className={m.ear} />
      <div className={m.screen} data-tone={tone}>
        <Word ratio={2.1}>{venue?.name ?? 'TAPI'}</Word>
        <div className={m.card}>
          <b>{copy[locale].menu.title}</b>
          {dishes.map((dish) => <span key={dish.id}><span>{pickText(dish.name, locale)}</span><span>{money(dish.priceGrosze ?? 0, locale)}</span></span>)}
        </div>
      </div>
    </div>
  );
}
