/**
 * The „Secret Key” of Apple for Supabase, made from the .p8 file. Works for six months, Apple allows no longer.
 *
 *   node tools/apple-secret.mjs AuthKey_ABC123DEFG.p8 TEAM_ID SERVICES_ID
 *
 * Nothing leaves this computer. docs/LOGOWANIE.md says where to take the three from and where to paste the result.
 */
import { sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

/** The most Apple takes is 15 777 000 seconds; a day less, for a clock that runs ahead. */
const LIFE_S = 15_777_000 - 86_400;

export function appleSecret({ key, keyId, team, client, now = Date.now() }) {
  const iat = Math.floor(now / 1000);
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const said = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: team, iat, exp: iat + LIFE_S, aud: 'https://appleid.apple.com', sub: client })}`;
  return { secret: `${said}.${sign('sha256', Buffer.from(said), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`, until: new Date((iat + LIFE_S) * 1000) };
}

if (process.argv[1] && basename(process.argv[1]) === 'apple-secret.mjs') {
  const [file = '', team = '', client = ''] = process.argv.slice(2);
  const keyId = /AuthKey_([A-Z0-9]{10})\.p8$/.exec(file)?.[1];
  if (!keyId || !/^[A-Z0-9]{10}$/.test(team) || !client.includes('.')) {
    console.error('\n  Tak: node tools/apple-secret.mjs AuthKey_ABC123DEFG.p8 TEAM_ID SERVICES_ID\n  Pliku od Apple nie zmieniaj nazwy, jest w niej numer klucza.\n');
    process.exit(1);
  }
  try {
    const { secret, until } = appleSecret({ key: readFileSync(file, 'utf8'), keyId, team, client });
    console.log(`\n${secret}\n\n  Wklej to w Supabase w polu „Secret Key (for OAuth)”.\n  Działa do ${until.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}. Ustaw przypomnienie tydzień wcześniej i zrób nowe tym samym poleceniem.\n`);
  } catch (error) {
    console.error(`\n  Nie udało się odczytać klucza z „${file}”: ${error instanceof Error ? error.message : error}\n`);
    process.exit(1);
  }
}
