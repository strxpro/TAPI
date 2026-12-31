import type { Period } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Asks TAPI for a plan with an invoice. Answers true once the request is really in. */
    'plan-request': { params: { plan: 'pro' | 'vip'; period: Period }; result: true };
    /** „Dane do faktury”, kept once for the plan, the stand and stickers. */
    'invoice-data': { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.plan': () => import('./Plan') },
  sheets: { 'plan-request': () => import('./Request'), 'invoice-data': () => import('./InvoiceSheet') },
});
