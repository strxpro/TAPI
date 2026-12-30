import type { ArgsOf, Methods, ResultOf } from '@tapi/api/contract';

/** The only methods this site reads. All of them are `public`: nobody is signed in here. */
export type SiteRead =
  | 'venues.get'
  | 'venues.list'
  | 'venues.menu'
  | 'events.list'
  | 'events.get'
  | 'reviews.list'
  | 'tap.preview'
  | 'invites.preview'
  | 'talks.preview'
  | 'plans.get';

type PublicOnly<M extends keyof Methods> = Methods[M]['auth'] extends 'public' ? M : never;
/** Does not compile when somebody adds a method that needs an account. */
export type _AllPublic = SiteRead extends PublicOnly<SiteRead> ? true : never;

export interface SiteData {
  mode: 'demo' | 'live';
  /** Rejects with `ApiError`, exactly like `api.call` in the app. */
  read<M extends SiteRead>(method: M, args: ArgsOf<M>): Promise<ResultOf<M>>;
}
