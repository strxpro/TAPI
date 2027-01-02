import type { Me } from '../../api/contract';
import { storage } from '../../feel/bridge';

/** What a new account is asked and may leave for later. */
export const QUESTIONS = ['likes', 'heard', 'with', 'home', 'born'] as const;
export type Question = (typeof QUESTIONS)[number];
const ANSWERED: Record<Question, (me: Me) => unknown> = { likes: (me) => me.interests.length, born: (me) => me.birthYear, heard: (me) => me.heardFrom, with: (me) => me.goesWith, home: (me) => me.home };
export const questionsLeft = (me: Me): Question[] => QUESTIONS.filter((one) => !ANSWERED[one](me));
/** Those with one touch for an answer: the sheet `heard` asks them one after another. */
export type Quick = Exclude<Question, 'likes'>;
export const quickLeft = (me: Me): Quick[] => questionsLeft(me).filter((one) => one !== 'likes');

/** Somebody would rather not say: on this phone nobody asks again. */
const KEY = 'guest.heard.no';
export const maybeAsked = (): boolean => storage.get(KEY) === null;
export const asksNoMore = (): void => void storage.set(KEY, '1').catch(() => {});
