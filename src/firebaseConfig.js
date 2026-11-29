// Web config only names the Firebase project; it is not a secret. Security comes from
// firestore.rules and, above all, from everything being encrypted before it is sent.
// EXPO_PUBLIC_USE_EMULATORS=1 (set in .env.development, so `expo start`) talks to the local emulators instead.
export const useEmulators = process.env.EXPO_PUBLIC_USE_EMULATORS === '1';

// Firebase project kryptiq-abhi26.
const live = {
  apiKey: 'AIzaSyBzMckpmwlUqdtSctUSLrXByFKg3hOsH0w',
  authDomain: 'kryptiq-abhi26.firebaseapp.com',
  projectId: 'kryptiq-abhi26',
  storageBucket: 'kryptiq-abhi26.firebasestorage.app',
  messagingSenderId: '944706650961',
  appId: '1:944706650961:web:0faedb3720f32e73540970',
};

export const firebaseConfig = useEmulators ? { apiKey: 'demo-key', projectId: 'demo-kryptiq', authDomain: 'demo-kryptiq.firebaseapp.com' } : live;
