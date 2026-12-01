// Settings: fingerprint, auto-lock, master password, Chrome import, backups, sign out.
import { useEffect, useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';
import Constants from 'expo-constants';
import { Btn, Card, Field, Icon, IconBtn, Msg, Page, T, toast, useC, useConfirm, useTheme } from '../ui';
import { changeMasterPassword, currentRawKey, deleteAccount, explain, getVault, lock, makeBackup, pendingChanges, restoreBackup, saveMany, signOut, useVault } from '../vault';
import { usePref } from '../prefs';
import { disableFingerprint, enableFingerprint, fingerprintAvailable, fingerprintOn, pickTextFile, saveTextFile } from '../device';
import { OPTIONS, useAutoLockSetting, withoutAutoLock } from '../autolock';
import { masterPasswordProblem } from '../generator';
import { readPasswordCsv } from '../importCsv';

const H = ({ children }) => <T size={17} weight="700" role="heading" aria-level={2}>{children}</T>;

export default function Settings({ go, back }) {
  const { email } = useVault();
  const confirm = useConfirm();
  const leave = async () => {
    const n = pendingChanges();
    const message = n
      ? `${n} change${n > 1 ? 's' : ''} haven't reached your account yet (no internet). Signing out now loses ${n > 1 ? 'them' : 'it'}. Connect to the internet first.`
      : 'Your passwords stay safe in your account. You will need your email and master password to sign in again.';
    if (await confirm({ title: 'Sign out?', message, ok: n ? 'Sign out anyway' : 'Sign out' })) signOut();
  };
  return (
    <Page eyebrow={`Signed in as ${email}`} title="Settings" left={back ? <IconBtn ring icon="chevron-back" label="Back" onPress={back} /> : null}
      right={<IconBtn ring icon="lock-closed-outline" label="Lock now" onPress={lock} />}>
      <Fingerprint />
      <AutoLock />
      <Appearance />
      <SiteIcons />
      <ImportChrome go={go} />
      <Backup />
      <ChangePassword />
      <Btn label="Sign out" kind="danger" icon="log-out-outline" onPress={leave} />
      <DeleteAccount />
      <T size={12} muted style={{ textAlign: 'center' }}>Kryptiq {Constants.expoConfig?.version}</T>
    </Page>
  );
}

function Choice({ label, on, onPress }) {
  const c = useC();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" aria-checked={on} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
      <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.accent : c.muted} />
      <T>{label}</T>
    </Pressable>
  );
}

// Real website icons come from DuckDuckGo, which then learns which sites are in the vault. Off unless chosen.
function SiteIcons() {
  const c = useC();
  const [on, setOn] = usePref('siteIcons', false);
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <H>Website icons</H>
          <T muted size={14}>Show each site's real logo instead of a coloured letter. The icons are fetched from DuckDuckGo, so DuckDuckGo can see which websites you have saved (not your usernames or passwords).</T>
        </View>
        <Switch value={on} onValueChange={setOn} accessibilityLabel="Show website icons" trackColor={{ true: c.ink, false: c.line }} thumbColor="#fff" />
      </View>
    </Card>
  );
}

function Fingerprint() {
  const { uid } = useVault();
  const [avail, setAvail] = useState(false);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { fingerprintAvailable().then(setAvail); fingerprintOn(uid).then(setOn); }, [uid]);
  if (Platform.OS === 'web') return null;
  const toggle = async () => {
    setErr('');
    try {
      if (on) { await disableFingerprint(uid); setOn(false); toast('Fingerprint unlock is off.'); }
      else { await enableFingerprint(uid, currentRawKey()); setOn(true); toast('Fingerprint unlock is on.'); }
    } catch (e) { setErr(/cancel/i.test(e.message) ? '' : 'Could not turn on fingerprint unlock. ' + e.message); }
  };
  return (
    <Card tone="mint">
      <H>Fingerprint unlock</H>
      {avail ? <>
        <T muted>Open the vault with your fingerprint or face instead of typing the master password. You still need the master password on a new device.</T>
        <Btn label={on ? 'Turn off' : 'Turn on'} kind={on ? 'plain' : 'primary'} icon="finger-print" onPress={toggle} />
      </> : <T muted>Add a fingerprint or face in your phone's settings to use this.</T>}
      <Msg text={err} />
    </Card>
  );
}

function AutoLock() {
  const [ms, setMs] = useAutoLockSetting();
  return (
    <Card tone="lavender">
      <H>Lock automatically</H>
      <View accessibilityRole="radiogroup">
        {OPTIONS.map((o) => <Choice key={o.ms} label={o.label} on={ms === o.ms} onPress={() => setMs(o.ms)} />)}
      </View>
      <T size={13} muted>It also locks after this long without use (at least 1 minute).</T>
    </Card>
  );
}

const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['system', Platform.OS === 'web' ? 'Same as this computer' : 'Same as my phone']];
function Appearance() {
  const { mode, setMode } = useTheme();
  return (
    <Card>
      <H>Appearance</H>
      <View accessibilityRole="radiogroup">
        {THEMES.map(([id, label]) => <Choice key={id} label={label} on={mode === id} onPress={() => setMode(id)} />)}
      </View>
    </Card>
  );
}

function ImportChrome({ go }) {
  const confirm = useConfirm();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setErr('');
    try {
      const text = await withoutAutoLock(pickTextFile);
      if (text == null) return;
      const { entries, skipped } = readPasswordCsv(text);
      const key = (e) => `${e.url || ''}\n${e.username || ''}\n${e.password || ''}`; // saved entries drop empty fields
      const have = new Set(getVault().entries.map(key));
      const fresh = entries.filter((e) => !have.has(key(e)));
      if (!fresh.length) { setErr('Everything in that file is already in your vault.'); return; }
      const extra = [entries.length - fresh.length && `${entries.length - fresh.length} already in your vault`, skipped && `${skipped} without a password`].filter(Boolean).join(', ');
      if (!(await confirm({ title: `Import ${fresh.length} passwords?`, message: extra ? `Skipping ${extra}.` : undefined, ok: 'Import' }))) return;
      setBusy(true);
      await saveMany(fresh);
      await confirm({ title: `Imported ${fresh.length} passwords`, message: 'Now delete the CSV file you exported: anyone who opens it can read every password in it. Empty the Recycle Bin too.', ok: 'Done', alert: true });
      go('home', {}, 'home');
    } catch (e) { setErr(explain(e)); } finally { setBusy(false); }
  };
  return (
    <Card tone="peach">
      <H>Import from Chrome</H>
      <T muted>In Chrome on your PC: open chrome://password-manager/settings, choose "Export passwords" and save the file. Then pick that file here. Edge, Firefox and Bitwarden exports work too.</T>
      <Msg text={err} />
      <Btn label={busy ? 'Importing…' : 'Pick the CSV file'} icon="download-outline" onPress={run} disabled={busy} />
    </Card>
  );
}

function Backup() {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(['', 'bad']);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setMsg(['', 'bad']);
    try {
      const day = new Date().toISOString().slice(0, 10);
      await withoutAutoLock(() => saveTextFile(`kryptiq-backup-${day}.json`, makeBackup(), 'application/json'));
      setMsg(['Backup saved. It is encrypted: it opens only with the master password you have today.', 'good']);
    } catch (e) { setMsg([explain(e), 'bad']); }
  };
  const restore = async () => {
    setMsg(['', 'bad']);
    if (!pw) { setMsg(['Enter the master password the backup was made with, then pick the file.', 'bad']); return; }
    try {
      const text = await withoutAutoLock(pickTextFile);
      if (text == null) return;
      setBusy(true);
      const n = await restoreBackup(text, pw);
      setPw('');
      setMsg([`Restored ${n} passwords.`, 'good']);
    } catch (e) { setMsg([explain(e), 'bad']); } finally { setBusy(false); }
  };
  return (
    <Card>
      <H>Backup</H>
      <T muted>Your vault already syncs to your account. A backup file is a spare copy in case you ever lose access to it. Keep one on a USB stick or in Google Drive.</T>
      <Btn label="Save a backup file" icon="save-outline" onPress={save} />
      <Field label="Master password of the backup (to restore)" value={pw} onChangeText={setPw} secret autoComplete="off" />
      <Btn label={busy ? 'Restoring…' : 'Restore from a backup file'} icon="refresh-outline" onPress={restore} disabled={busy} />
      <Msg text={msg[0]} tone={msg[1]} />
    </Card>
  );
}

function DeleteAccount() {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return <Btn label="Delete account" kind="link" onPress={() => setOpen(true)} />;
  const submit = async () => {
    if (!pw) { setErr('Enter your master password.'); return; }
    const sure = await confirm({ title: 'Delete your account?', message: 'Every password, bank, card, passkey and note in Kryptiq is erased, from your account and from this device. This can\'t be undone.', ok: 'Delete everything', danger: true });
    if (!sure) return;
    setBusy(true); setErr('');
    try { await deleteAccount(pw); } catch (e) { setErr(e.message === 'wrong-password' ? 'Your master password is wrong.' : explain(e)); setBusy(false); }
  };
  return (
    <Card>
      <H>Delete account</H>
      <T muted>Erases your account and everything in it. Make a backup first (above) if you might want your passwords later. You need to be online.</T>
      <Field label="Master password" value={pw} onChangeText={setPw} secret autoComplete="current-password" />
      <Msg text={err} />
      <Btn label={busy ? 'Deleting…' : 'Delete my account'} kind="danger" icon="trash-outline" onPress={submit} disabled={busy} />
      <Btn label="Cancel" onPress={() => { setOpen(false); setPw(''); setErr(''); }} disabled={busy} />
    </Card>
  );
}

function ChangePassword() {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const e = { cur: cur ? '' : 'Enter your current master password.', next: masterPasswordProblem(next), next2: next2 === next ? '' : 'The two passwords are different.' };
    if (!e.next && next === cur) e.next = 'That is the same as your current one.';
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await changeMasterPassword(cur, next);
      setCur(''); setNext(''); setNext2('');
      setErrors({ done: 'Master password changed. Other devices will ask you to sign in again. Old backup files still open with the old one.' });
    } catch (err) { setErrors({ form: err.message === 'wrong-password' ? 'Your current master password is wrong.' : explain(err) }); }
    finally { setBusy(false); }
  };
  return (
    <Card>
      <H>Change master password</H>
      <Field label="Current master password" value={cur} onChangeText={setCur} secret error={errors.cur} autoComplete="current-password" />
      <Field label="New master password" value={next} onChangeText={setNext} secret error={errors.next} autoComplete="new-password" />
      <Field label="Type the new one again" value={next2} onChangeText={setNext2} secret error={errors.next2} autoComplete="new-password" />
      <Msg text={errors.form} />
      <Msg text={errors.done} tone="good" />
      <Btn label={busy ? 'Changing…' : 'Change master password'} onPress={submit} disabled={busy} />
    </Card>
  );
}
