// Phone/browser features: clipboard, fingerprint unlock, files, screenshot blocking.
import { Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { toB64 } from './vaultCrypto';

const native = Platform.OS !== 'web';
export const CLIPBOARD_SECONDS = 30;

// ---- clipboard ----
let clearTimer = null;
export async function copySecret(text) {
  // Sensitive: Android 13+ and keyboards don't show it in clipboard previews.
  await Clipboard.setStringAsync(text, {
    android: { isSensitive: true },
    ios: { localOnly: true, expiresAt: new Date(Date.now() + CLIPBOARD_SECONDS * 1000) },
  });
  clearTimeout(clearTimer);
  // ponytail: clears whatever is on the clipboard then; checking first needs clipboard-read permission on web.
  clearTimer = setTimeout(() => Clipboard.setStringAsync('').catch(() => {}), CLIPBOARD_SECONDS * 1000);
}

// ---- fingerprint unlock (phone only) ----
// The vault key goes into Android's hardware-backed keystore, released only after a fingerprint/face check.
// If fingerprints change, Android throws the key away and the master password is needed again.
const fpKey = (uid) => `kryptiq_vk_${uid}`;
const fpFlag = (uid) => `kryptiq_fp_${uid}`;

export async function fingerprintAvailable() {
  if (!native) return false;
  try { return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync()); } catch { return false; }
}

export async function fingerprintOn(uid) {
  if (!native) return false;
  return (await SecureStore.getItemAsync(fpFlag(uid)).catch(() => null)) === '1';
}

export async function enableFingerprint(uid, rawKey) {
  await SecureStore.setItemAsync(fpKey(uid), toB64(rawKey), { requireAuthentication: true, authenticationPrompt: 'Turn on fingerprint unlock' });
  await SecureStore.setItemAsync(fpFlag(uid), '1');
}

export async function disableFingerprint(uid) {
  if (!native) return;
  await SecureStore.deleteItemAsync(fpKey(uid)).catch(() => {});
  await SecureStore.deleteItemAsync(fpFlag(uid)).catch(() => {});
}

// Returns the vault key (base64) or null if the person cancelled. Throws if the key is gone.
export async function readKeyWithFingerprint(uid) {
  try {
    const v = await SecureStore.getItemAsync(fpKey(uid), { requireAuthentication: true, authenticationPrompt: 'Unlock Kryptiq' });
    if (!v) throw new Error('gone');
    return v;
  } catch (e) {
    if (/cancel/i.test(String(e?.message))) return null;
    await disableFingerprint(uid);
    throw new Error('Fingerprint unlock was turned off because the phone\'s fingerprints changed. Use your master password, then turn it on again in Settings.');
  }
}

// ---- screenshots ----
export function blockScreenshots() {
  if (native) ScreenCapture.preventScreenCaptureAsync('kryptiq').catch((e) => console.error('screenshot block failed', e));
}

// ---- files ----
export async function saveTextFile(name, text, mimeType) {
  if (!native) {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('Saving files is not available on this phone.');
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  try { await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: 'Save your Kryptiq backup' }); }
  finally { try { file.delete(); } catch {} }
}

// Returns the file's text, or null if the person cancelled.
export async function pickTextFile() {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled) return null;
  const asset = res.assets[0];
  if (asset.size && asset.size > 20 * 1024 * 1024) throw new Error('That file is too large.');
  if (!native) return asset.file ? asset.file.text() : (await fetch(asset.uri)).text();
  const file = new File(asset.uri);
  try { return await file.text(); } finally { try { file.delete(); } catch {} } // don't leave a copy in the app's cache
}
