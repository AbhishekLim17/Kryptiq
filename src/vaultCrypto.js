// Kryptiq encryption. Everything here runs on the device; nothing secret leaves it.
// Uses only the WebCrypto API (globalThis.crypto.subtle): built into browsers and Node,
// and provided on the phone by react-native-quick-crypto (see installCrypto.native.js).
//
//   master password + email --PBKDF2-SHA256--> master key (never stored, never sent)
//   master key --HKDF "enc"-->  key that locks the vault key
//   master key --HKDF "auth"--> Firebase sign-in password (one-way: can't get back to the master key)
//   vault key (random)      --AES-256-GCM--> each entry, bound to its id

export const ITERATIONS = 600_000; // OWASP 2023 minimum for PBKDF2-SHA256

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const toB64 = (bytes) => {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
};
export const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// The salt must be known before sign-in (the vault is only readable once signed in),
// so it comes from the email, like Bitwarden. Unique per person, which is all a salt needs.
const saltFor = (email) =>
  subtle().digest('SHA-256', enc.encode('kryptiq:v1:' + email.trim().toLowerCase()));

export async function pbkdf2(password, salt, iterations) {
  const base = await subtle().importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256);
}

async function hkdf(keyBytes, info) {
  const base = await subtle().importKey('raw', keyBytes, 'HKDF', false, ['deriveBits']);
  return subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, 256);
}

const aesKey = (bytes, usages) => subtle().importKey('raw', bytes, 'AES-GCM', false, usages);

async function seal(key, bytes, aad) {
  const iv = random(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, bytes);
  return { iv: toB64(iv), ct: toB64(ct) };
}

async function open(key, box, aad) {
  return subtle().decrypt({ name: 'AES-GCM', iv: fromB64(box.iv), additionalData: enc.encode(aad) }, key, fromB64(box.ct));
}

// Runs the slow step once. Returns what unlock/create need.
export async function deriveKeys(email, password, iterations = ITERATIONS) {
  const master = await pbkdf2(password, await saltFor(email), iterations);
  const [encBytes, authBytes] = await Promise.all([hkdf(master, 'kryptiq:enc'), hkdf(master, 'kryptiq:auth')]);
  return {
    wrapKey: await aesKey(encBytes, ['encrypt', 'decrypt']),
    authPassword: toHex(authBytes), // used as the Firebase Auth password
  };
}

const vaultKeyFrom = (raw) => aesKey(raw, ['encrypt', 'decrypt']);

// New account: makes a random vault key and locks it with the master password.
// `meta` is stored in Firestore as is; `vaultKeyRaw` stays on the device.
export async function createVault(email, password, iterations = ITERATIONS) {
  const { wrapKey, authPassword } = await deriveKeys(email, password, iterations);
  const vaultKeyRaw = random(32);
  const meta = { v: 1, kdf: 'PBKDF2-SHA256', iterations, wrappedKey: await seal(wrapKey, vaultKeyRaw, 'vault-key') };
  return { meta, authPassword, vaultKeyRaw, vaultKey: await vaultKeyFrom(vaultKeyRaw) };
}

// Throws if the password is wrong (AES-GCM refuses to open).
export async function unlockVault(meta, wrapKey) {
  const vaultKeyRaw = new Uint8Array(await open(wrapKey, meta.wrappedKey, 'vault-key'));
  return { vaultKeyRaw, vaultKey: await vaultKeyFrom(vaultKeyRaw) };
}

// New master password: same vault key re-locked, so no entry needs re-encrypting.
export async function rewrapVault(meta, vaultKeyRaw, email, newPassword) {
  const { wrapKey, authPassword } = await deriveKeys(email, newPassword, meta.iterations);
  return { meta: { ...meta, wrappedKey: await seal(wrapKey, vaultKeyRaw, 'vault-key') }, authPassword };
}

// The entry id is bound in, so a ciphertext can't be moved onto another entry unnoticed.
export const encryptEntry = (vaultKey, id, entry) => seal(vaultKey, enc.encode(JSON.stringify(entry)), 'entry:' + id);
export const decryptEntry = async (vaultKey, id, box) => JSON.parse(dec.decode(await open(vaultKey, box, 'entry:' + id)));

export { toHex };
