import type { PlanPlaceRef, PlanRequest } from '../../api/contract';
import { defineFeature } from '../../shell/routes';
import type { Shorts } from './days';

declare module '../../shell/routes' {
  interface RouteParams {
    /** „Plan na dziś”: the rest of today for a sum of money, grown out of its button in „Odkrywaj”. */
    'guest.today': Record<never, never>;
    /** A plan that nobody has saved yet. Everything needed to draw it again lies in the parameters. */
    'guest.draft': { request: PlanRequest; stops: PlanPlaceRef[]; name: string; shorts?: Shorts };
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** One stop of the plan that is open under the sheet: everything the fingers can do, with buttons. */
    'plan-stop': { params: { board: string; at: string }; result: void };
    /** One more place for the day that is open. */
    'plan-add': { params: { board: string }; result: void };
    'plan-share': { params: { planId: string }; result: void };
    'plan-name': { params: { planId: string }; result: void };
  }
}

export default defineFeature({
  routes: {
    'guest.today': () => import('./Today'),
    'guest.planner': () => import('./Planner'),
    'guest.draft': () => import('./Draft'),
    'guest.plan': () => import('./Plan'),
    'guest.plans': () => import('./Plans'),
  },
  sheets: {
    'plan-stop': () => import('./StopSheet'),
    'plan-add': () => import('./AddSheet'),
    'plan-share': () => import('./ShareSheet'),
    'plan-name': () => import('./NameSheet'),
  },
});
