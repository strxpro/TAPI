import { createContext } from 'react';
import type { PackNode } from '../motion/pack';

/** The stack a block lies in; `null` inside a block, which starts anew. */
export const PackContext = createContext<PackNode | null>(null);
/** Does the room have a fixed height that blocks divide between them? False on a scrolling screen. */
export const FillContext = createContext(false);
/** Inside something that scrolls a finger may only be passing. */
export const ScrollContext = createContext(false);
/** How long a finger must rest before a block in a scrolling list answers, ms. */
export const PASSING_MS = 55;
