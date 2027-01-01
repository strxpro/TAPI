/** One code, whoever gave it: a friend, an evening or a standing crew. A person does not know which one they were given. */
import { data } from '../../api';
import { CODE_ALPHABET, cleanCode, isApiError, parseLink, type InvitePreview } from '../../api/contract';
import { router } from '../../shell/app';

export const CODE_LENGTH = 8;
/** The code in what was typed or pasted, also in a whole link. `null` = it is none. */
export function codeIn(typed: string): string | null {
  const code = parseLink(typed)?.code ?? cleanCode(typed);
  return code.length === CODE_LENGTH && [...code].every((sign) => CODE_ALPHABET.includes(sign)) ? code : null;
}

/** What opens it, or `null` when nobody has given out such a code. */
export async function whereTo(code: string): Promise<(() => void) | null> {
  const tries = await Promise.all((['room', 'friend'] as const).map(async (kind: InvitePreview['kind']) => ({ kind, answer: await data.ask('invites.preview', { kind, code }) })));
  if (!tries.some(({ answer }) => answer.ok)) {
    const crew = await data.ask('talks.preview', { code });
    if (crew.ok) return () => void router.push('guest.talk-join', { code });
  }
  // An invitation that ran out is still an invitation: its own screen says what now.
  const found = tries.find(({ answer }) => answer.ok) ?? tries.find(({ answer }) => !answer.ok && !isApiError(answer.error, 'not_found'));
  return found ? () => void router.push('guest.invite', { kind: found.kind, code }) : null;
}
