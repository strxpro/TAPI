/** The admin's side: decisions, venues, people, messages, the business. */
import type { Handlers } from '../context';
import { adminCity } from './admin.city';
import { adminCrowd } from './admin.crowd';
import { queue } from './admin.queue';
import { adminListed } from './admin.listed';
import { adminVenues } from './admin.venues';

export const admin: Handlers = { ...queue, ...adminVenues, ...adminListed, ...adminCity, ...adminCrowd };
