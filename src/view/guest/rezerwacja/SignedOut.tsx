import { requireSession } from '../../api';
import { useLocale } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty } from '../../kit';
import type { GateReason } from '../../shell/sheets';

/** A list that belongs to a person, looked at without an account. */
export function SignedOut({ reason, title }: { reason: GateReason; title: string }) {
  const w = glossary[useLocale()];
  return <Empty title={title} next={{ name: w.buttons.signIn, onPress: () => void requireSession(() => undefined, reason) }}>{w.errors.not_signed_in.body}</Empty>;
}
