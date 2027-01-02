/** „Plan na dziś” in „Odkrywaj”: one big button with one sentence. Touched, it grows into the whole screen (`guest.today`). */
import { memo } from 'react';
import { currencyIn, useQuery, useSession } from '../../api';
import { feel, Icon, Nazwa, Pietro } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { readDay } from '../plan/day';
import { PLAN_HUE } from '../plan/hue';
import type { City, Room } from './data';
import { words } from './words';

export const PlanDoor = memo(function PlanDoor({ city, room, hue }: { city: City; room: Room; hue: number }) {
  const t = useT(words);
  const f = useFormat();
  const own = useQuery('plans.today', {}, { enabled: Boolean(useSession()?.me) }).data ?? null;
  const { sum } = readDay(currencyIn(city.town));
  const stops = own?.draft.stops ?? [];
  const sentence = own ? t('planYours') : sum === null ? t('planAny') : t('planFor', { sum: f.money(sum * 100, { currency: currencyIn(city.town) }) });
  const note = own ? [stops[0]?.arrive, stops[0] && f.pick(stops[0].place.name)].filter(Boolean).join(', ') || own.name : t('planNoteShort');
  return (
    <Pietro hue={hue} full={false} id="plan">
      <button type="button" className="pd" data-press="" {...barwa(PLAN_HUE)} onClick={() => { feel('rosnie'); if (own) router.push('guest.plan', { planId: own.id }); else router.push('guest.today', {}); }}>
        {/* The road of the day: its stops, and at the end the way into it. */}
        <svg className="pd-road" viewBox="0 0 350 104" preserveAspectRatio="none" aria-hidden="true"><path d="M-14 44C50 20 78 86 142 74S236 30 300 52" /></svg>
        <Nazwa as="h2" max={44} lines={2} width={room.width - 84} height={88}>{sentence}</Nazwa>
        <small>{note}</small>
        <i><Icon name="arrow" size={26} weight={2.8} /></i>
      </button>
    </Pietro>
  );
});
