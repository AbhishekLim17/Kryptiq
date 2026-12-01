// The vault: account, lock state, and the decrypted entries (in memory only while unlocked).
// Firestore holds users/{uid} {meta} and users/{uid}/entries/{id} {iv, ct, updatedAt}: all ciphertext.
// A copy of that ciphertext is kept on the device so the vault opens offline.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, getReactNativePersistence, browserLocalPersistence, connectAuthEmulator, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut as fbSignOut, deleteUser,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider,
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, collection, getDoc, getDocsFromServer, setDoc, deleteDoc, onSnapshot, writeBatch,
} from 'firebase/firestore';
import { firebaseConfig, useEmulators } from './firebaseConfig';
import { disableFingerprint } from './device';
import { FIELD_KEYS, typeOf } from './types';
import { deriveKeys, createVault, unlockVault, rewrapVault, encryptEntry, decryptEntry, fromB64 } from './vaultCrypto';

// ---- tiny store for React ----
let state = { phase: 'loading', email: '', uid: '', entries: [], syncing: false };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
export const useVault = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state);
export const getVault = () => state;

// ---- secrets, never in `state` so they can't leak into renders or logs ----
let vaultKey = null, vaultKeyRaw = null, meta = null, unsubEntries = null, busy = false;
const docsById = new Map(); // id -> {iv, ct, updatedAt} as stored
const plain = new Map(); // id -> decrypted entry

let auth, db;
const cacheKey = (uid) => `kryptiq:cache:${uid}`;
const userDoc = () => doc(db, 'users', state.uid);
const entriesCol = () => collection(db, 'users', state.uid, 'entries');

export function init() {
  if (auth) return;
  if (!firebaseConfig) { set({ phase: 'noConfig' }); return; }
  const app = initializeApp(firebaseConfig);
  // getReactNativePersistence exists only in the phone build of firebase/auth.
  auth = initializeAuth(app, { persistence: Platform.OS === 'web' ? browserLocalPersistence : getReactNativePersistence(AsyncStorage) });
  db = getFirestore(app);
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  onAuthStateChanged(auth, async (user) => {
    if (busy) return; // signIn/signUp handle their own state
    if (!user) { forget(); set({ phase: 'signedOut', email: '', uid: '' }); return; }
    if (state.phase === 'unlocked' && state.uid === user.uid) return;
    const cached = await readCache(user.uid);
    meta = cached?.meta ?? null;
    set({ phase: 'locked', email: user.email, uid: user.uid });
  });
}

// ---- local copy of the ciphertext ----
async function readCache(uid) {
  try { return JSON.parse((await AsyncStorage.getItem(cacheKey(uid))) || 'null'); } catch { return null; }
}
let cacheTimer = null;
function writeCache() {
  clearTimeout(cacheTimer);
  // Copy now: locking clears docsById, and an empty copy written later would hide the vault offline.
  const uid = state.uid, data = JSON.stringify({ meta, docs: Object.fromEntries(docsById) });
  cacheTimer = setTimeout(() => AsyncStorage.setItem(cacheKey(uid), data).catch((e) => console.error('cache write failed', e)), 300);
}

// ---- changes the server hasn't confirmed yet ----
// Firestore keeps unsent writes only in memory, so closing the app offline would lose them.
// Each change is stored here (ciphertext, like the cache) and removed once the server confirms it.
// ponytail: last change sent wins; an offline edit replayed later overwrites a newer edit made elsewhere.
const outboxKey = (uid) => `kryptiq:outbox:${uid}`;
const outbox = new Map(); // id -> {iv, ct, updatedAt} to save, or null to delete
let outboxUid = '', outboxWrite = Promise.resolve();
function storeOutbox() {
  const uid = outboxUid, data = JSON.stringify(Object.fromEntries(outbox));
  outboxWrite = outboxWrite.then(() => (outbox.size ? AsyncStorage.setItem(outboxKey(uid), data) : AsyncStorage.removeItem(outboxKey(uid))))
    .catch((e) => console.error('outbox write failed', e));
  return outboxWrite;
}
async function loadOutbox(uid) {
  if (outboxUid === uid) return;
  outbox.clear(); outboxUid = uid;
  try { for (const [id, d] of Object.entries(JSON.parse((await AsyncStorage.getItem(outboxKey(uid))) || '{}'))) outbox.set(id, d); } catch { /* unreadable: nothing pending */ }
}
export const pendingChanges = () => outbox.size;

function send(id, d) {
  const ref = doc(db, 'users', state.uid, 'entries', id);
  (d ? setDoc(ref, d) : deleteDoc(ref)).then(
    () => { if (outbox.get(id) === d) { outbox.delete(id); storeOutbox(); } },
    (e) => {
      console.error('sync failed', e);
      if (e?.code === 'permission-denied' && outbox.get(id) === d) { outbox.delete(id); storeOutbox(); } // would fail forever
    });
}
async function queue(id, d) {
  outbox.set(id, d);
  await storeOutbox(); // on the device before we return, so closing the app can't lose it
  send(id, d);
}

// ---- errors in plain words ----
export function explain(e) {
  const code = e?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return 'Email or master password is wrong.';
  if (code === 'auth/email-already-in-use') return 'An account with this email already exists. Sign in instead.';
  if (code === 'auth/invalid-email') return 'That email address doesn\'t look right.';
  if (code === 'auth/too-many-requests') return 'Too many tries. Wait a few minutes and try again.';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return 'No internet connection. Try again when you are online.';
  if (code === 'permission-denied') return 'The server refused that change.';
  if (e?.name === 'OperationError' || e?.message === 'wrong-password') return 'Wrong master password.';
  return e?.message || 'Something went wrong.';
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('offline'), { code: 'unavailable' })), ms))]);

// Opens the vault key. A password change in progress leaves the new lock in `next`.
async function openKey(m, wrapKey) {
  try { return await unlockVault(m, wrapKey); } catch (e) {
    if (!m.next) throw e;
    const r = await unlockVault({ ...m, wrappedKey: m.next }, wrapKey);
    meta = { ...m, wrappedKey: m.next }; delete meta.next;
    setDoc(userDoc(), { meta }).catch(() => {}); // finish the interrupted change
    return r;
  }
}

// ---- account ----
export async function signUp(email, password) {
  busy = true;
  try {
    const v = await createVault(email, password);
    const { user } = await createUserWithEmailAndPassword(auth, email.trim(), v.authPassword);
    set({ uid: user.uid, email: user.email });
    try { await setDoc(userDoc(), { meta: v.meta }); } catch (e) { await deleteUser(user).catch(() => {}); throw e; }
    meta = v.meta;
    await opened(v.vaultKey, v.vaultKeyRaw);
  } finally { busy = false; }
}

export async function signIn(email, password) {
  busy = true;
  try {
    const { wrapKey, authPassword } = await deriveKeys(email, password);
    const { user } = await signInWithEmailAndPassword(auth, email.trim(), authPassword);
    set({ uid: user.uid, email: user.email });
    const snap = await getDoc(userDoc());
    if (!snap.exists()) throw new Error('This account has no vault. It may not have been created with Kryptiq.');
    meta = snap.data().meta;
    const k = await openKey(meta, wrapKey);
    await opened(k.vaultKey, k.vaultKeyRaw);
  } catch (e) {
    if (auth.currentUser && state.phase !== 'unlocked') await fbSignOut(auth).catch(() => {});
    set({ phase: 'signedOut', uid: '', email: '' });
    throw e;
  } finally { busy = false; }
}

// Master password again, after a lock. Works offline from the local copy.
export async function unlock(password) {
  try { const fresh = await withTimeout(getDoc(userDoc()), 4000); if (fresh.exists()) meta = fresh.data().meta; } catch { /* offline: use the copy */ }
  if (!meta) throw new Error('Connect to the internet once to open your vault on this device.');
  const { wrapKey } = await deriveKeys(state.email, password, meta.iterations);
  const k = await openKey(meta, wrapKey).catch(() => { throw new Error('wrong-password'); });
  await opened(k.vaultKey, k.vaultKeyRaw);
}

// Fingerprint path: the vault key came out of the phone's secure storage.
export async function unlockWithRawKey(b64) {
  const raw = fromB64(b64);
  const key = await globalThis.crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  await opened(key, raw);
}

export const currentRawKey = () => vaultKeyRaw; // only for turning on fingerprint unlock

function forget() {
  session++;
  unsubEntries?.(); unsubEntries = null;
  vaultKey = null; vaultKeyRaw = null;
  docsById.clear(); plain.clear();
}

export function lock() {
  if (state.phase !== 'unlocked') return;
  forget();
  set({ phase: 'locked', entries: [] });
}

// Nothing of this account stays on the device.
async function clearDevice(uid) {
  if (!uid) return;
  clearTimeout(cacheTimer); // a copy still waiting to be written would bring it back
  await AsyncStorage.multiRemove([cacheKey(uid), outboxKey(uid)]).catch(() => {});
  outbox.clear(); outboxUid = '';
}

export async function signOut() {
  const uid = state.uid;
  busy = true;
  forget(); meta = null;
  if (uid) await disableFingerprint(uid); // the next person on this device must not get in by fingerprint
  try { await fbSignOut(auth); } finally { busy = false; }
  await clearDevice(uid);
  set({ phase: 'signedOut', uid: '', email: '', entries: [] });
}

// Erases everything: entries, the locked vault key, and the sign-in itself. Needs the master password and internet.
export async function deleteAccount(password) {
  const user = auth.currentUser, uid = state.uid;
  const { wrapKey, authPassword } = await deriveKeys(state.email, password, meta.iterations);
  await unlockVault(meta, wrapKey).catch(() => { throw new Error('wrong-password'); });
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(state.email, authPassword)); // fails offline, before anything is erased
  busy = true;
  try {
    forget();
    outbox.clear(); await storeOutbox(); // unsent changes must not bring entries back
    const ids = (await getDocsFromServer(entriesCol())).docs.map((d) => d.id);
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + 400)) batch.delete(doc(entriesCol(), id));
      await batch.commit();
    }
    await deleteDoc(userDoc());
    await disableFingerprint(uid);
    await deleteUser(user);
  } finally { busy = false; }
  meta = null;
  await clearDevice(uid);
  set({ phase: 'signedOut', uid: '', email: '', entries: [] });
}

// ---- entries ----
const publish = () => set({ entries: [...plain.values()].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })) });

async function decryptInto(key, id, d) {
  try { plain.set(id, { ...(await decryptEntry(key, id, d)), id, updatedAt: d.updatedAt }); }
  catch { plain.set(id, { id, title: '(damaged entry)', broken: true, updatedAt: d.updatedAt }); }
}

// Each unlock is a new session; work left over from a locked session must not touch the new one.
let session = 0;

async function opened(key, raw) {
  const mine = ++session;
  const alive = () => mine === session && vaultKey === key;
  vaultKey = key; vaultKeyRaw = raw;
  const cached = await readCache(state.uid);
  for (const [id, d] of Object.entries(cached?.docs ?? {})) { if (!alive()) return; docsById.set(id, d); await decryptInto(key, id, d); }
  // Changes from last time that never reached the server: show them, and send them again.
  await loadOutbox(state.uid);
  for (const [id, d] of outbox) {
    if (!alive()) return;
    if (d) { docsById.set(id, d); await decryptInto(key, id, d); } else { docsById.delete(id); plain.delete(id); }
  }
  if (!alive()) return;
  set({ phase: 'unlocked' });
  publish();
  for (const [id, d] of outbox) send(id, d); // before listening, so the first server answer already includes them

  let chain = Promise.resolve(); // decrypt snapshots in order
  set({ syncing: true });
  unsubEntries = onSnapshot(entriesCol(), (snap) => {
    const changes = snap.docChanges();
    chain = chain.then(async () => {
      for (const ch of changes) {
        if (!alive()) return;
        const id = ch.doc.id;
        if (ch.type === 'removed') { docsById.delete(id); plain.delete(id); continue; }
        const d = ch.doc.data();
        docsById.set(id, d);
        await decryptInto(key, id, d);
      }
      if (!alive()) return;
      // First server answer is the full list: drop cached entries deleted elsewhere.
      if (!snap.metadata.fromCache && changes.length === snap.size) {
        const live = new Set(snap.docs.map((x) => x.id));
        for (const id of [...docsById.keys()]) if (!live.has(id)) { docsById.delete(id); plain.delete(id); }
      }
      publish();
      writeCache();
      set({ syncing: false });
    });
  }, (e) => { console.error('sync failed', e); set({ syncing: false }); });
}

// Only known fields are kept; empty ones are dropped so entries stay small.
const clean = (e) => {
  const out = { type: typeOf(e), title: (e.title || '').trim() || 'Untitled', group: e.group || '', favorite: !!e.favorite };
  for (const k of FIELD_KEYS) {
    const v = typeof e[k] === 'string' ? (k === 'password' || k === 'notes' || k === 'recovery' ? e[k] : e[k].trim()) : '';
    if (v) out[k] = v;
  }
  return out;
};

export async function saveEntry(entry) {
  const id = entry.id || doc(entriesCol()).id;
  const d = { ...(await encryptEntry(vaultKey, id, clean(entry))), updatedAt: Date.now() };
  // Don't wait for the server: the listener shows it at once, and it is sent when the phone is online.
  await queue(id, d);
  return id;
}

export async function deleteEntry(id) {
  await queue(id, null);
}

// Many at once (import / restore). Firestore batches hold up to 500 writes.
export async function saveMany(list) {
  for (let i = 0; i < list.length; i += 400) {
    const batch = writeBatch(db);
    for (const e of list.slice(i, i + 400)) {
      const id = e.id || doc(entriesCol()).id;
      batch.set(doc(entriesCol(), id), { ...(await encryptEntry(vaultKey, id, clean(e))), updatedAt: Date.now() });
    }
    await withTimeout(batch.commit(), 30000);
  }
}

// ---- master password change ----
// 1) store the new lock beside the old one, 2) change the sign-in password, 3) drop the old lock.
// If it stops halfway, the next sign-in finds `next` and finishes the job (see openKey).
export async function changeMasterPassword(current, next) {
  const user = auth.currentUser;
  const { wrapKey, authPassword: oldAuth } = await deriveKeys(state.email, current, meta.iterations);
  await unlockVault(meta, wrapKey).catch(() => { throw new Error('wrong-password'); });
  const { meta: newMeta, authPassword } = await rewrapVault(meta, vaultKeyRaw, state.email, next);
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(state.email, oldAuth));
  await setDoc(userDoc(), { meta: { ...meta, next: newMeta.wrappedKey } });
  await updatePassword(user, authPassword);
  meta = newMeta;
  await setDoc(userDoc(), { meta });
  writeCache();
}

// ---- encrypted backup file ----
export function makeBackup() {
  return JSON.stringify({ app: 'kryptiq', v: 1, email: state.email, createdAt: new Date().toISOString(), meta, entries: Object.fromEntries(docsById) });
}

// Opens a backup with the master password it was made with, and adds/overwrites its entries.
export async function restoreBackup(text, password) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error('That is not a Kryptiq backup file.'); }
  if (b?.app !== 'kryptiq' || !b.meta || !b.entries) throw new Error('That is not a Kryptiq backup file.');
  const { wrapKey } = await deriveKeys(b.email, password, b.meta.iterations);
  const { vaultKey: oldKey } = await unlockVault(b.meta, wrapKey).catch(() => { throw new Error('That is not the master password this backup was made with.'); });
  const list = [];
  for (const [id, d] of Object.entries(b.entries)) list.push({ ...(await decryptEntry(oldKey, id, d)), id });
  await saveMany(list);
  return list.length;
}
