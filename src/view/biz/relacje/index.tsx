import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** A story that is out, or was: as the guest sees it, and the way to take it down. */
    'biz-story': { params: { storyId: Id; /** It went out a moment ago. */ fresh?: boolean }; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.story-new': () => import('./StoryNew'), 'biz.event-edit': () => import('./EventEdit') },
  sheets: { 'biz-story': () => import('./StorySheet') },
});
