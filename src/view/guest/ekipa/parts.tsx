/** Small things the crew, the evening and the day plan have in common. */
import type { ReactNode } from 'react';
import { data, isApiError, requireSession, useProblem, type ApiError } from '../../api';
import { copyText, share } from '../../feel/bridge';
import { glossary, type AskKey, type Glossary } from '../../i18n/glossary';
import { useLocale } from '../../i18n/core';
import { Block, Button, feel, Line, Offline, Problem, say, Stack, Text, Word } from '../../kit';

export const useWords = (): Glossary => glossary[useLocale()];
export const cap = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] || name;
/** ABCD EFGH: a code is read out loud in halves. */
export const halves = (code: string): string => (code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code);
export const serverNow = (): number => data.serverNow();

/** The first answer did not come. Offline and broken look different, and both have a way on. */
export function Trouble({ error, onAgain, height, grow }: { error: ApiError | null; onAgain(): void; height?: number; grow?: number }) {
  const problem = useProblem(error);
  const words = useWords();
  const size = { ...(height !== undefined && { height }), ...(grow !== undefined && { grow }) };
  // Trying the same thing again does not help without an account or with old terms: the same sheet asks for both.
  const next = isApiError(error, 'not_signed_in') || (isApiError(error, 'not_allowed') && error.details.reason === 'terms')
    ? { name: words.buttons.signIn, onPress: () => void requireSession(async () => onAgain(), 'crew') }
    : { name: words.buttons.retry, onPress: onAgain };
  const state = isApiError(error, 'server') ? <Problem onAgain={onAgain} {...size}>{problem?.body}</Problem> : isApiError(error, 'offline') ? <Offline onAgain={onAgain} {...size} /> : <Problem next={next} {...size} {...(problem && { title: problem.title })}>{problem?.body}</Problem>;
  // Alone on a screen it takes the whole of it.
  return height === undefined && grow === undefined ? <Stack>{state}</Stack> : state;
}

/** Why something did not go through, under the button that tried. Nothing when nobody is to blame. */
export function Refusal({ error }: { error: ApiError | null }) {
  const problem = useProblem(error, serverNow());
  if (!problem) return null;
  return (
    <div role="alert" style={{ padding: '6px 14px' }}>
      <Text kind="small">{problem.title}</Text>
      <Text kind="note">{problem.body}</Text>
    </div>
  );
}

/** A question in the place of the button that raised it. */
export function Ask({ what, title, body, yes, no, busy, error, onYes, onNo }: { what?: AskKey; title?: string; body?: string; yes?: string; no?: string; busy: boolean; error?: ApiError | null; onYes(): void; onNo(): void }) {
  const words = useWords();
  const ask = what ? words.ask[what] : null;
  return (
    <Stack>
      <Block tone="active" grow={0} pad="22px 22px 24px">
        <Text kind="row" as="h2">{title ?? ask?.title}</Text>
        <Text kind="body" style={{ marginTop: 8 }}>{body ?? ask?.body}</Text>
      </Block>
      <Line height={76}>
        <Button tone="block" grow={1} onPress={onNo}>{no ?? (ask ? words.buttons[ask.no] : words.buttons.back)}</Button>
        <Button grow={1} busy={busy} onPress={onYes}>{yes ?? (ask ? words.buttons[ask.yes] : words.buttons.remove)}</Button>
      </Line>
      {error ? <Refusal error={error} /> : null}
    </Stack>
  );
}

/** The title of a sheet: letters as wide as the free room, clear of the ×. */
export const SheetTitle = ({ children, height = 62 }: { children: string; height?: number }) => (
  <Word heading={2} height={height} maxSize={58} valign="middle" style={{ margin: '4px 76px 6px 14px' }}>{children}</Word>
);

export const Gap = ({ children }: { children: ReactNode }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>{children}</div>;

/** The share sheet of the phone; where there is none the link lands on the clipboard and we say so. */
export async function sendLink(text: string, url: string, copied: string): Promise<boolean> {
  try {
    const { shared } = await share({ text, url });
    if (shared) feel('zgoda');
    return shared;
  } catch {
    return copyLink(url, copied);
  }
}
export async function copyLink(text: string, copied: string): Promise<boolean> {
  try {
    await copyText(text);
    feel('klocek');
    say(copied);
    return true;
  } catch {
    feel('opor');
    return false;
  }
}
