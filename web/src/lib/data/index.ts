import 'server-only';
import { cache } from 'react';
import { ApiError, isApiError, type ErrorCode, type MenuSection, type VenueDetail } from '@tapi/api/contract';
import { database } from '@/lib/env';
import { demo, sampleCode } from './demo';
import { live } from './live';
import type { SiteData } from './types';

/** Real venues when there is a database, otherwise samples. Never samples instead of a broken database. */
export const data: SiteData = database ? live : demo;

/** One venue is read by the page and by its metadata: ask once. By slug, or by id from an old link. */
export const venueBy = cache(async (slugOrId: string): Promise<VenueDetail | null> => {
  try {
    return await data.read('venues.get', { slug: slugOrId });
  } catch (error) {
    if (!isApiError(error, 'not_found')) throw error;
  }
  if (!/^[0-9a-f-]{36}$/i.test(slugOrId)) return null;
  return orNull(data.read('venues.get', { venueId: slugOrId }));
});

export const menuOf = cache(async (venue: VenueDetail): Promise<MenuSection[]> =>
  venue.hasMenu ? data.read('venues.menu', { venueId: venue.id }) : [],
);

/** `null` for things that are not there (any more). Every other failure goes on. */
export async function orNull<T>(answer: Promise<T>): Promise<T | null> {
  try {
    return await answer;
  } catch (error) {
    if (isApiError(error, 'not_found')) return null;
    throw error;
  }
}

/** For blocks a page can live without: a failure leaves an empty place, not a broken page. */
export async function orEmpty<T>(answer: Promise<T>, empty: T): Promise<T> {
  try {
    return await answer;
  } catch (error) {
    if (error instanceof ApiError) return empty;
    throw error;
  }
}

/** The answer or the code of the failure, for pages that explain what went wrong. */
export async function attempt<T>(answer: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; code: ErrorCode }> {
  try {
    return { ok: true, value: await answer };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, code: error.code };
    throw error;
  }
}

/** The address of a sample stand, for „Zobacz, co pokaże telefon”. Codes of real venues are never given away. */
export const standOf = (slug: string): string | null => {
  const code = data.mode === 'demo' ? sampleCode(slug) : null;
  return code && `/s/${code}`;
};
