import type { MetadataRoute } from 'next';
import { indexable, siteUrl } from '@/lib/env';

export const dynamic = 'force-dynamic';

/**
 * Nothing is closed to robots: a page they may not open cannot tell them `noindex`, and codes, invitations
 * and samples all do.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, ...(indexable ? { sitemap: `${siteUrl}/sitemap.xml`, host: siteUrl } : {}) };
}
