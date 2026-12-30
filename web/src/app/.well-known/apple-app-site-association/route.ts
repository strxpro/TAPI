import { makeLink, SITE, type LinkKind } from '@tapi/api/contract';
import { APP_ID, appleTeamId } from '@/lib/env';

export const dynamic = 'force-dynamic';

const KINDS: readonly LinkKind[] = ['venue', 'event', 'stand', 'claim', 'friend', 'room', 'plan', 'team', 'crew'];

/** Which links iPhones open in the app. Without a Team ID there is no app to name, so there is no file. */
export function GET(): Response {
  if (!appleTeamId) return new Response(null, { status: 404 });
  const appID = `${appleTeamId}.${APP_ID}`;
  const components = KINDS.map((kind) => ({ '/': makeLink(kind, 'x').slice(SITE.length, -1) + '*', caseSensitive: false }));
  return Response.json(
    { applinks: { details: [{ appIDs: [appID], components }] }, webcredentials: { apps: [appID] } },
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
