// Signed in but locked: master password, or fingerprint on the phone.
import { useEffect, useRef, useState } from 'react';
import { Btn, Card, Field, Hero, Msg, Page, useConfirm } from '../ui';
import { explain, signOut, unlock, unlockWithRawKey, useVault } from '../vault';
import { fingerprintOn, readKeyWithFingerprint } from '../device';

export default function Unlock() {
  const confirm = useConfirm();
  const { email, uid } = useVault();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [fp, setFp] = useState(false);
  const tried = useRef(false);

  const withFingerprint = async () => {
    setErr('');
    try {
      const key = await readKeyWithFingerprint(uid);
      if (key) await unlockWithRawKey(key);
    } catch (e) { setErr(e.message); setFp(false); }
  };

  useEffect(() => {
    fingerprintOn(uid).then((on) => {
      setFp(on);
      if (on && !tried.current) { tried.current = true; withFingerprint(); }
    });
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps -- ask for the fingerprint once per account, not on every render

  const submit = async () => {
    if (!pw) { setErr('Enter your master password.'); return; }
    setBusy(true); setErr('');
    try { await unlock(pw); } catch (e) { setErr(explain(e)); setBusy(false); }
  };

  const leave = async () => {
    if (await confirm({ title: 'Sign out?', message: 'Your passwords stay safe in your account. You will need your email and master password to sign in again.', ok: 'Sign out' })) signOut();
  };

  return (
    <Page bottomGap={32}>
      <Hero icon="lock-closed" eyebrow={email} title="Your vault is locked" />
      <Card tone="mint">
        <Field label="Master password" value={pw} onChangeText={setPw} secret autoFocus={!fp} autoComplete="current-password" onSubmitEditing={submit} />
        <Msg text={err} />
        <Btn kind="primary" label={busy ? 'Unlocking…' : 'Unlock'} onPress={submit} disabled={busy} />
        {fp ? <Btn icon="finger-print" label="Use fingerprint" onPress={withFingerprint} /> : null}
      </Card>
      <Btn label="Sign out" kind="link" onPress={leave} />
    </Page>
  );
}
