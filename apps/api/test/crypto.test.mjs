import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { encryptSecret, decryptSecret, parseMasterKey, constantTimeStringEqual, hashPassword, verifyPassword, createSessionToken, readSessionToken, sha256 } from '../src/common/crypto.ts';

const key = randomBytes(32);
const context = { id: randomUUID(), environmentId: randomUUID(), name: 'DATABASE_URL' };

test('key configuration rejects invalid lengths, non-hex and repeated characters', () => {
  assert.deepEqual(parseMasterKey(key.toString('hex')), key);
  for (const bad of ['', 'not-a-key', 'f'.repeat(64), 'g'.repeat(64), 'a'.repeat(62)]) assert.throws(()=>parseMasterKey(bad));
});
test('AES-GCM round trips empty, Unicode, multiline and large values', () => {
  for (const value of ['', 'private_value', 'line one\nline two\n', 'credential-\u{1f510}-\u0915', 'x'.repeat(16384)]) {
    const encrypted = encryptSecret(key, context, value);
    assert.equal(decryptSecret(key, context, encrypted), value);
    assert.equal(Buffer.from(encrypted.nonce, 'base64').length, 12);
    assert.equal(Buffer.from(encrypted.tag, 'base64').length, 16);
    if (value) assert.notEqual(encrypted.ciphertext, value);
  }
});
test('fresh nonces produce different ciphertext for the same secret', () => {
  const a = encryptSecret(key, context, 'same value');
  const b = encryptSecret(key, context, 'same value');
  assert.notEqual(a.nonce, b.nonce);
  assert.notEqual(a.ciphertext, b.ciphertext);
});
test('tampered ciphertext, nonce and tag fail authentication', () => {
  const record = encryptSecret(key, context, 'sensitive data');
  for (const field of ['ciphertext', 'nonce', 'tag']) {
    const bytes = Buffer.from(record[field], 'base64'); bytes[0] ^= 1;
    assert.throws(()=>decryptSecret(key, context, { ...record, [field]: bytes.toString('base64') }));
  }
});
test('different keys, versions, secret IDs, environments and names cannot decrypt', () => {
  const record = encryptSecret(key, context, 'sensitive data');
  assert.throws(()=>decryptSecret(randomBytes(32), context, record));
  assert.throws(()=>decryptSecret(key, context, { ...record, keyVersion: 2 }));
  for (const field of ['id', 'environmentId', 'name']) assert.throws(()=>decryptSecret(key, { ...context, [field]: randomUUID() }, record));
});
test('scrypt passwords are salted and verified without storing plaintext', async () => {
  const password = 'a test-only long passphrase';
  const a = await hashPassword(password), b = await hashPassword(password);
  assert.notEqual(a, b); assert.ok(!a.includes(password));
  assert.equal(await verifyPassword(password, a), true);
  assert.equal(await verifyPassword('incorrect', a), false);
  assert.equal(await verifyPassword(password, null), false);
  assert.equal(await verifyPassword(password, 'bad-format'), false);
});
test('session tokens are random, hashed and strictly parsed', () => {
  const a = createSessionToken(), b = createSessionToken();
  assert.match(a.token, /^[a-f0-9]{64}$/);
  assert.notEqual(a.token, b.token); assert.equal(a.tokenHash, sha256(a.token));
  assert.notEqual(a.token, a.tokenHash);
  assert.equal(readSessionToken(`other=123; envvault_session=${a.token}`, 'envvault_session'), a.token);
  assert.equal(readSessionToken('envvault_session=not-valid', 'envvault_session'), null);
  assert.equal(readSessionToken(`envvault_session=${a.token}; envvault_session=${b.token}`, 'envvault_session'), null);
  assert.equal(readSessionToken(undefined, 'envvault_session'), null);
});
test('constant-time string equality handles different lengths', () => {
  assert.equal(constantTimeStringEqual('alpha', 'alpha'), true);
  assert.equal(constantTimeStringEqual('alpha', 'beta'), false);
  assert.equal(constantTimeStringEqual('', 'alpha'), false);
});
