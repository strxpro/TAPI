import type { ContactCard } from '../api/contract';

/** What a visiting card or a full venue page already has. */
export type Contact = Pick<ContactCard, 'name' | 'address' | 'lat' | 'lng' | 'phone' | 'links'> & Partial<Pick<ContactCard, 'email' | 'updatedAt'>>;
export interface ContactMore {
  /** The venue's page in TAPI: `makeLink('venue', slug)`. */
  page?: string;
  /** One line kept with the contact, for example who gave these data and when. */
  note?: string;
}

const LINKS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['googleProfile', 'Google']] as const;
const clean = (text: string): string => text.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');

/** At most 75 bytes in a line, and never half a letter: „ł” takes two. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  let out = '';
  let used = 0;
  for (const char of line) {
    const size = bytes.encode(char).length;
    if (used + size > 75) {
      out += '\r\n ';
      used = 1;
    }
    out += char;
    used += size;
  }
  return out;
}

/** The venue as a contact for the phone's address book: vCard 3.0, which both the iPhone and Android read. Only what the venue has given. */
export function vcardOf(contact: Contact, { page, note }: ContactMore = {}): string {
  const { name, address, lat, lng, phone, email, links, updatedAt } = contact;
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'N:;;;;', `FN:${clean(name)}`, `ORG:${clean(name)}`, 'X-ABShowAs:COMPANY'];
  if (phone) lines.push(`TEL;TYPE=WORK,VOICE:${phone.replace(/[^\d+]/g, '')}`);
  if (email) lines.push(`EMAIL;TYPE=INTERNET:${clean(email)}`);
  if (address) lines.push(`ADR;TYPE=WORK:;;${clean(address)};;;;`, `GEO:${lat};${lng}`);
  if (links.website) lines.push(`URL:${links.website}`);
  const named: (readonly [string, string])[] = LINKS.flatMap(([key, label]) => (links[key] ? [[links[key], label] as const] : []));
  if (page) named.push([page, 'TAPI']);
  named.forEach(([url, label], i) => lines.push(`item${i + 1}.URL:${url}`, `item${i + 1}.X-ABLabel:${label}`));
  if (note) lines.push(`NOTE:${clean(note)}`);
  if (updatedAt) lines.push(`REV:${updatedAt}`);
  return [...lines, 'END:VCARD', ''].map(fold).join('\r\n');
}

const PLAIN: Record<string, string> = { ł: 'l', Ł: 'L', ß: 'ss', æ: 'ae', ø: 'o' };
/** A name every phone takes for a file: „Kawiarnia Pod Żółwiem” → „kawiarnia-pod-zolwiem”. */
export const fileNameOf = (name: string): string =>
  name.replace(/[łŁßæø]/g, (char) => PLAIN[char] ?? char).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z\d]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '') || 'tapi';
