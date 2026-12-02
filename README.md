# Kryptiq

A personal password manager: an Android app and a website for the PC, built from one Expo codebase. You remember one master password; Kryptiq remembers the rest.

## How it keeps passwords safe

Everything is encrypted on your device before it is saved anywhere. Firebase only ever stores scrambled data.

```
master password + email ──PBKDF2-SHA256, 600,000 rounds──▶ master key   (never stored, never sent)
master key ──HKDF "enc"──▶  key that locks the vault key
master key ──HKDF "auth"──▶ Firebase sign-in password (one way: can't lead back to the master key)
vault key (random, 256-bit) ──AES-256-GCM──▶ each entry, bound to its id
```

- **One password to type.** The Firebase login password is derived from the master password, so it is never the master password itself.
- **The server can't read anything.** Firestore holds `users/{uid} {meta}` (the vault key, locked) and `users/{uid}/entries/{id} {iv, ct, updatedAt}`. The rules (`firestore.rules`) refuse any other fields, so plain text can't be stored by mistake.
- **Changing the master password** re-locks the vault key; entries are not touched. If a change is interrupted, the next sign-in finishes it.
- **Forgotten master password = lost vault.** Nobody can reset it. Write it down and keep it at home.

## Features

- Look: light grey ground, black panels, mint / lavender / peach pills, black bottom bar (Security · Home · Tools)
- Home: how many logins, Generate / Add, a chart of groups (all vs strong), recently changed logins
- Security: weak and reused passwords, vault health
- Five kinds of item (fields in `src/types.js`; forms and detail screens are built from it):
  - **Passwords**: website, username, password, notes
  - **Bank accounts**: account number, IFSC, customer ID, net banking and transaction passwords, MPIN, UPI PIN, ATM PIN, TPIN, registered mobile
  - **Cards**: number (typo check), expiry, CVV, PIN, shown as a card
  - **Passkeys**: a record of where each passkey is saved (Google Password Manager, iCloud Keychain, Windows Hello, security key…) plus its recovery codes. The passkey itself can't be copied out of the device that holds it.
  - **Secure notes**
- Security also flags easy PINs (1234, repeats, years) and the same PIN at two banks or cards
- Groups (Personal, Work, Finance, Shopping, Social, Gaming), favourites
- Sign in, lock and unlock (offline too, from an encrypted copy on the device)
- Add, edit, delete and search entries; password generator (8 to 64 characters, numbers and symbols optional) with a strength check
- Website icons are off by default; turning them on asks DuckDuckGo for each site's icon (it then sees which sites you saved)
- One-tap copy; the clipboard is cleared after 30 seconds and marked sensitive on Android 13+
- Auto-lock: when you leave the app, or after 1, 5 or 15 minutes, and after that long without use
- Fingerprint/face unlock on the phone (vault key in the Android keystore, released only after a biometric check; removed on sign-out or if fingerprints change)
- Screenshots and the recent-apps preview are blocked on the phone
- Import from Chrome, Edge, Firefox or Bitwarden CSV exports (duplicates skipped)
- Encrypted backup file and restore

## Develop

```
npm install
npm run emulators      # Firebase Auth + Firestore emulators (needs Java 21)
npm run web            # http://localhost:8081; development builds talk to the emulators (.env.development)
npm test               # crypto, generator and CSV import
npm run test:rules     # Firestore rules, on the emulator
py -P scripts/make-icons.py      # rebuild all icons from assets/logo-source.png (needs Pillow)
```

The phone build needs native code (react-native-quick-crypto), so Expo Go won't run it. Build an APK instead:

```
npx eas-cli@latest build -p android --profile apk
```

## Release (real Firebase project)

1. Put the web config into `live` in `src/firebaseConfig.js`. It is not a secret.
2. In the Firebase console: Authentication → enable **Email/Password**. Create the Firestore database.
3. `firebase deploy --only firestore:rules --project <id>`
4. Website: `npx expo export -p web` then `firebase deploy --only hosting --project <id>`. `firebase.json` sets a strict Content-Security-Policy.
5. APK: the EAS command above.
6. Turn on 2-step verification for the Google account that owns the Firebase project. Whoever controls it could change the website's code.

## Known limits

- Changes made offline on the phone wait in memory; if the app is closed before it is back online, they are lost. Reading works offline.
- The clipboard is cleared 30 seconds after copying even if you copied something else in between.
- No autofill into other apps (copy-paste only), no sharing, no folders, no account deletion from the app.
