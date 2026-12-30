import { androidFingerprints, APP_ID } from '@/lib/env';

export const dynamic = 'force-dynamic';

/** Proof for Android that the app and the site belong together. No certificate, no file. */
export function GET(): Response {
  if (!androidFingerprints.length) return new Response(null, { status: 404 });
  return Response.json(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: androidFingerprints },
      },
    ],
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
