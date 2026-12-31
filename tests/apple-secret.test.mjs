import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import test from 'node:test';
import { appleSecret } from '../tools/apple-secret.mjs';

test('the secret for Apple is signed with the key of the owner and lives as long as Apple allows, no longer', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const now = Date.parse('2027-01-05T12:00:00Z');
  const { secret, until } = appleSecret({ key: privateKey.export({ type: 'pkcs8', format: 'pem' }), keyId: 'KEY1234567', team: 'TEAM123456', client: 'app.tapi.logowanie', now });
  const [head, body, signature] = secret.split('.');
  assert.ok(verify('sha256', Buffer.from(`${head}.${body}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  const read = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());
  assert.deepEqual(read(head), { alg: 'ES256', kid: 'KEY1234567' });
  const { iss, aud, sub, iat, exp } = read(body);
  assert.deepEqual([iss, aud, sub, iat], ['TEAM123456', 'https://appleid.apple.com', 'app.tapi.logowanie', now / 1000]);
  assert.ok(exp - iat < 15_777_000 && exp - iat > 180 * 86_400);
  assert.equal(until.getTime(), exp * 1000);
});
