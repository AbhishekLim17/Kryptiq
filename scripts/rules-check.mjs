// Run: npm run test:rules  (local emulator only; needs Java 21)
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, deleteDoc, terminate } from 'firebase/firestore';
import { createVault, encryptEntry } from '../src/vaultCrypto.js';

async function client(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-kryptiq' }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const v = await createVault(`${name}@example.test`, 'a long master password');
  const { user } = await createUserWithEmailAndPassword(auth, `${name}@example.test`, v.authPassword);
  return { db, uid: user.uid, ...v };
}
const denied = (p) => p.then(() => assert.fail('should be denied'), (e) => assert.equal(e.code, 'permission-denied'));

const a = await client('a'), b = await client('b');
const userA = doc(a.db, 'users', a.uid);
const entry = async (id) => ({ ...(await encryptEntry(a.vaultKey, id, { title: 'Bank', password: 'x' })), updatedAt: Date.now() });

// The owner can store the locked vault key and encrypted entries.
await setDoc(userA, { meta: a.meta });
await setDoc(doc(a.db, 'users', a.uid, 'entries', 'e1'), await entry('e1'));
assert.equal((await getDoc(doc(a.db, 'users', a.uid, 'entries', 'e1'))).data().iv.length, 16);
await setDoc(userA, { meta: { ...a.meta, next: a.meta.wrappedKey } }); // password change step
await setDoc(userA, { meta: a.meta });

// Nobody else can read or write it.
await denied(getDoc(doc(b.db, 'users', a.uid)));
await denied(getDoc(doc(b.db, 'users', a.uid, 'entries', 'e1')));
await denied(setDoc(doc(b.db, 'users', a.uid, 'entries', 'e2'), await entry('e2')));
await denied(deleteDoc(doc(b.db, 'users', a.uid, 'entries', 'e1')));
await denied(setDoc(doc(b.db, 'users', a.uid), { meta: b.meta }));

// Only ciphertext is accepted: no extra (plain) fields, no weak key settings.
await denied(setDoc(doc(a.db, 'users', a.uid, 'entries', 'e3'), { ...(await entry('e3')), title: 'Bank' }));
await denied(setDoc(doc(a.db, 'users', a.uid, 'entries', 'e3'), { password: 'plain', updatedAt: 1 }));
await denied(setDoc(userA, { meta: { ...a.meta, iterations: 1000 } }));
await denied(setDoc(userA, { meta: a.meta, email: 'leak@example.test' }));
await denied(deleteDoc(doc(b.db, 'users', a.uid))); // nobody else can delete the vault key
await denied(setDoc(doc(a.db, 'other', 'x'), { a: 1 }));

// The owner can delete entries, and the whole account.
await deleteDoc(doc(a.db, 'users', a.uid, 'entries', 'e1'));
await deleteDoc(userA);

console.log('rules ok');
await Promise.all([terminate(a.db), terminate(b.db)]);
process.exit(0);
