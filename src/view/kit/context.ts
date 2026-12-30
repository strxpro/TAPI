import { createContext } from 'react';
import type { PackNode } from '../motion/pack';

/** Kept for a screen that still moves its own blocks (the party after a tap). Always `null` now. */
export const PackContext = createContext<PackNode | null>(null);
/** Inside something that scrolls a finger may only be passing. */
export const ScrollContext = createContext(false);
/** Is this card inside another one? Then it has no shadow and a smaller corner. */
export const InsideContext = createContext(false);
/** How long a finger must rest before a card in a scrolling list answers, ms. */
export const PASSING_MS = 55;
