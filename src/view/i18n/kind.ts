import type { L10n, Locale, VenueKind } from '../api/contract';
import { glossary } from './glossary';

/** What the place is, in its own words when they are known („Restauracja i pizzeria”), otherwise the name of its kind. */
export const kindText = (venue: { kind: VenueKind; kindName?: L10n | null }, locale: Locale): string => venue.kindName?.[locale] || glossary[locale].venueKinds[venue.kind];
