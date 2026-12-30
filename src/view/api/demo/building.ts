/**
 * What stands in the contract and has no handler in the demo yet. Whoever writes the handler takes its name off the list in
 * the same commit: `demo.test.ts` fails when the list and the handlers disagree, in either direction.
 * The live engine has its own list, `../building.ts`.
 */
import type { MethodName } from '../contract';

export const BUILDING: ReadonlySet<MethodName> = new Set<MethodName>([
  'talks.list', 'talks.get', 'talks.messages', 'talks.sync', 'talks.preview', 'talks.stickers', 'talks.night', 'talks.setNight',
  'talks.openPair', 'talks.create', 'talks.join', 'talks.update', 'talks.setPrefs', 'talks.addPeople', 'talks.removePerson',
  'talks.renewCode', 'talks.leave', 'talks.markRead', 'talks.send', 'talks.edit', 'talks.removeMessage', 'talks.react',
  'talks.pin', 'talks.votePoll', 'talks.closePoll', 'talks.setEta',
]);
