import type { VenueLinks } from '../../api/contract';
import { LINK_HOSTS } from '../../config/business';

const NAMES = { instagram: 'instagram.com', facebook: 'facebook.com' } as const;

/** What a person writes → an address the server takes. `null` = nothing, `undefined` = does not belong here. */
export function linkOf(key: keyof VenueLinks, text: string): string | null | undefined {
  const clean = text.trim();
  if (!clean) return null;
  if ((key === 'instagram' || key === 'facebook') && /^@?[\w.-]{2,50}$/.test(clean) && !clean.includes('.com')) return `https://${NAMES[key]}/${clean.replace(/^@/, '')}`;
  const full = /^[a-z][a-z\d+.-]*:/i.test(clean) ? clean.replace(/^http:\/\//i, 'https://') : `https://${clean}`;
  try {
    const { protocol, hostname, href } = new URL(full);
    if (protocol !== 'https:' || !hostname.includes('.') || /\s/.test(clean)) return undefined;
    const hosts: readonly string[] = key === 'website' ? [] : LINK_HOSTS[key];
    if (hosts.length && !hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))) return undefined;
    return href.endsWith('/') && !full.endsWith('/') ? href.slice(0, -1) : href;
  } catch {
    return undefined;
  }
}
