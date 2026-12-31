/**
 * Liczby z src/view/config/business.ts jako migracja dla bazy.
 *
 *   node supabase/tests/app-config.mjs > supabase/migrations/00NN_liczby.sql
 *
 * Zmieniasz cenę albo limit? Zmień business.ts, uruchom to polecenie z nowym numerem i zatwierdź plik.
 * `npm run test:db` nie przejdzie, dopóki baza i business.ts mówią co innego.
 */
import { pathToFileURL } from 'node:url';

export const businessUrl = new URL('../../src/view/config/business.ts', import.meta.url);
/** Wiersze `app_config`: APP_CONFIG i nazwy rodzajów oraz tematów, po których szuka wyszukiwarka. */
export async function loadConfig() {
  const { APP_CONFIG, VENUE_KINDS, EVENT_KINDS, SPOT_KINDS, GROUP_TOPICS } = await import(businessUrl.href);
  return { ...APP_CONFIG, venue_kinds: VENUE_KINDS, event_kinds: EVENT_KINDS, spot_kinds: SPOT_KINDS, group_topics: GROUP_TOPICS };
}

export function configSql(config) {
  const rows = Object.entries(config).map(([key, value]) => {
    const text = JSON.stringify(value);
    if (text.includes('$cfg$')) throw new Error(`Klucz ${key} zawiera $cfg$`);
    return `  ('${key}', $cfg$${text}$cfg$)`;
  });
  return `-- Wygenerowane z src/view/config/business.ts przez supabase/tests/app-config.mjs. Nie edytuj ręcznie.

insert into public.app_config (key, value) values
${rows.join(',\n')}
on conflict (key) do update set value = excluded.value, updated_at = now()
 where public.app_config.value is distinct from excluded.value;
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.stdout.write(configSql(await loadConfig()));
}
