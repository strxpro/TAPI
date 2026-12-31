/** `_shared/contract.ts` is a copy. This is what keeps it honest. */
import { deepStrictEqual as equal } from 'node:assert';
import type * as real from '../../../src/view/api/contract.ts';
import { CITY, LIMITS, MENU_SCAN, NOTIFICATIONS, PLANNER, TEXT as REAL_TEXT } from '../../../src/view/config/business.ts';
import type { NotificationTopic as RealTopic } from '../../../src/view/config/business.ts';
import * as own from '../_shared/contract.ts';
import type { PlanWords } from '../plan-day/words.ts';

type Fits<A, B> = [A] extends [B] ? true : never;
const types: [
  Fits<own.MenuDraft, real.MenuDraft>,
  Fits<real.MenuDraft, own.MenuDraft>,
  Fits<real.PlanDraft, own.PlanFacts>,
  Fits<own.PlanPlaceRef, real.PlanPlaceRef>,
  Fits<real.PlanPlaceRef, own.PlanPlaceRef>,
  Fits<own.ErrorCode, real.ErrorCode>,
  Fits<real.ErrorCode, own.ErrorCode>,
  Fits<own.NotificationTopic, RealTopic>,
  Fits<RealTopic, own.NotificationTopic>,
  Fits<own.Locale, real.Locale>,
  Fits<own.OwnFailures['invalid'], real.ErrorDetails['invalid']>,
  Fits<own.OwnFailures['not_allowed'], real.ErrorDetails['not_allowed']>,
  Fits<own.OwnFailures['server'], real.ErrorDetails['server']>,
  Fits<PlanWords['notes'], string[]>,
] = [true, true, true, true, true, true, true, true, true, true, true, true, true, true];

Deno.test('the copied types and numbers are those of the contract', () => {
  equal(types.every(Boolean), true);
  equal(own.PHOTO_BYTES, LIMITS.photoBytes);
  equal(own.MENU_ITEMS, LIMITS.menuItems);
  equal(own.MENU_SCAN, MENU_SCAN);
  equal(own.PLAN_STOPS, PLANNER.maxStops);
  equal(own.TIME_ZONE, CITY.timezone);
  for (const [name, value] of Object.entries(own.TEXT)) equal(value, REAL_TEXT[name as keyof typeof own.TEXT], name);
});

Deno.test('every template fits into a push without being cut', async () => {
  const { toExpo } = await import('../push/handler.ts');
  for (const { topic, title, body, to } of Object.values(NOTIFICATIONS)) {
    for (const locale of ['pl', 'en', 'it'] as const) {
      const message = toExpo({
        id: '1', notificationId: 'n', token: 'ExponentPushToken[x]', topic, title: title[locale], body: body[locale],
        link: { to }, badge: null, consent: true, quiet: { from: LIMITS.quietFrom, to: LIMITS.quietTo }, expiresAt: null, attempt: 1, silent: false,
      }, new Date('2027-01-05T12:00:00Z'));
      equal([message.title, message.body], [title[locale], body[locale]]);
    }
  }
});
