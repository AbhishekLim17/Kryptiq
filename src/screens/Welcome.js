// Signed out: sign in, or create an account (which creates the vault).
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Btn, Card, Field, Hero, Icon, Msg, Page, T, useC } from '../ui';
import { explain, signIn, signUp } from '../vault';
import { masterPasswordProblem } from '../generator';

export default function Welcome() {
  const c = useC();
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const creating = mode === 'create';

  const submit = async () => {
    const e = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Enter your email address.';
    if (creating) {
      e.pw = masterPasswordProblem(pw);
      if (pw2 !== pw) e.pw2 = 'The two passwords are different.';
      if (!understood) e.understood = 'Please tick this box. There is no way to reset a forgotten master password.';
    } else if (!pw) e.pw = 'Enter your master password.';
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try { await (creating ? signUp(email, pw) : signIn(email, pw)); }
    catch (err) { setErrors({ form: explain(err) }); setBusy(false); }
  };

  const switchMode = (m) => { setMode(m); setErrors({}); setPw(''); setPw2(''); };

  return (
    <Page bottomGap={32}>
      <Hero icon="key" eyebrow={creating ? 'New here?' : 'Welcome back'} title={creating ? 'Create your vault' : 'Sign in'} />
      <T muted>One master password for all your passwords. Everything is locked on this device before it is saved.</T>

      <View role="tablist" style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 999, padding: 4 }}>
        {[['signin', 'Sign in'], ['create', 'Create account']].map(([m, label]) => (
          <Pressable key={m} onPress={() => switchMode(m)} role="tab" aria-selected={mode === m} accessibilityLabel={label}
            style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? c.ink : 'transparent' }}>
            <T weight="600" color={mode === m ? '#fff' : c.fg}>{label}</T>
          </Pressable>
        ))}
      </View>

      <Card tone="mint">
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="username" error={errors.email} />
        <Field label="Master password" value={pw} onChangeText={setPw} secret error={errors.pw}
          autoComplete={creating ? 'new-password' : 'current-password'} onSubmitEditing={creating ? undefined : submit} />
        {creating ? <>
          <Field label="Type it again" value={pw2} onChangeText={setPw2} secret error={errors.pw2} autoComplete="new-password" />
          <T size={13} muted>Tip: four random words, like "river-candle-orbit-mango", are strong and easy to remember. Write it on paper and keep it at home.</T>
          <Pressable onPress={() => setUnderstood(!understood)} accessibilityRole="checkbox" aria-checked={understood}
            accessibilityLabel="I understand that a forgotten master password can't be recovered"
            style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', minHeight: 44 }}>
            <Icon name={understood ? 'checkbox' : 'square-outline'} size={24} color={understood ? c.accent : c.muted} />
            <T style={{ flex: 1 }}>I understand that if I forget my master password, nobody can recover my passwords. Not even Kryptiq.</T>
          </Pressable>
          <Msg text={errors.understood} />
        </> : null}
        <Msg text={errors.form} />
        <Btn kind="primary" label={busy ? 'Opening your vault…' : creating ? 'Create my vault' : 'Sign in'} onPress={submit} disabled={busy} />
      </Card>
    </Page>
  );
}
