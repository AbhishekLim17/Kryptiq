import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import {
  pbkdf2, toHex, deriveKeys, createVault, unlockVault, rewrapVault, encryptEntry, decryptEntry,
} from './vaultCrypto.js';

const FAST = 1000; // real code uses 600k; tests only check the wiring
const EMAIL = 'me@example.com';

test('PBKDF2-SHA256 matches the published test vector', async () => {
  const out = await pbkdf2('password', new TextEncoder().encode('salt'), 1);
  assert.equal(toHex(out), '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b');
});

test('create, unlock and read an entry', async () => {
  const { meta, vaultKey } = await createVault(EMAIL, 'correct horse', FAST);
  const box = await encryptEntry(vaultKey, 'e1', { site: 'gmail.com', password: 'p@ss' });
  assert.ok(!JSON.stringify(box).includes('gmail'));

  const { wrapKey } = await deriveKeys(EMAIL, 'correct horse', FAST);
  const { vaultKey: again } = await unlockVault(meta, wrapKey);
  assert.deepEqual(await decryptEntry(again, 'e1', box), { site: 'gmail.com', password: 'p@ss' });
});

test('wrong password is rejected', async () => {
  const { meta } = await createVault(EMAIL, 'correct horse', FAST);
  const { wrapKey } = await deriveKeys(EMAIL, 'wrong horse', FAST);
  await assert.rejects(unlockVault(meta, wrapKey));
});

test('tampered or moved entries are rejected', async () => {
  const { vaultKey } = await createVault(EMAIL, 'pw', FAST);
  const box = await encryptEntry(vaultKey, 'e1', { a: 1 });
  const ct = Buffer.from(box.ct, 'base64'); ct[0] ^= 1;
  await assert.rejects(decryptEntry(vaultKey, 'e1', { ...box, ct: ct.toString('base64') }));
  await assert.rejects(decryptEntry(vaultKey, 'e2', box));
});

test('sign-in password: same for same login, different otherwise, and not the master password', async () => {
  const a = (await deriveKeys(EMAIL, 'pw', FAST)).authPassword;
  assert.equal(a, (await deriveKeys(' ME@example.com ', 'pw', FAST)).authPassword);
  assert.notEqual(a, (await deriveKeys('other@example.com', 'pw', FAST)).authPassword);
  assert.notEqual(a, (await deriveKeys(EMAIL, 'pw2', FAST)).authPassword);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('changing the master password keeps every entry readable', async () => {
  const { meta, vaultKey, vaultKeyRaw } = await createVault(EMAIL, 'old', FAST);
  const box = await encryptEntry(vaultKey, 'e1', { x: 'y' });
  const { meta: newMeta } = await rewrapVault(meta, vaultKeyRaw, EMAIL, 'new');

  await assert.rejects(unlockVault(newMeta, (await deriveKeys(EMAIL, 'old', FAST)).wrapKey));
  const { vaultKey: k } = await unlockVault(newMeta, (await deriveKeys(EMAIL, 'new', FAST)).wrapKey);
  assert.deepEqual(await decryptEntry(k, 'e1', box), { x: 'y' });
});
