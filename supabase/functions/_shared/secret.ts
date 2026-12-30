/**
 * Reads a secret: first the environment (Edge Functions → Secrets), then Vault.
 *
 * Supabase has two separate places for secrets and a key typed into one is invisible in the other,
 * so both are asked. Vault goes through `public.get_secret`, which only `service_role` may call.
 */
import { asService, Failure } from './db.ts';

const known = new Map<string, { value: string; until: number }>();
/** Short, so a replaced key works without a new deployment. */
const KEEP_MS = 5 * 60_000;

export async function secret(name: string): Promise<string | null> {
  const fromEnv = Deno.env.get(name)?.trim();
  if (fromEnv) return fromEnv;
  const kept = known.get(name);
  if (kept && kept.until > Date.now()) return kept.value;
  try {
    const value = await asService('get_secret', { secret_name: name });
    if (typeof value !== 'string' || !value.trim()) return null;
    known.set(name, { value: value.trim(), until: Date.now() + KEEP_MS });
    return value.trim();
  } catch (error) {
    if (error instanceof Failure) return null;
    throw error;
  }
}

/** For tests. */
export const forgetSecrets = (): void => known.clear();
