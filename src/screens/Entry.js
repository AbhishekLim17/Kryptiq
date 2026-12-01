// One item (password, bank account, card, passkey or secure note): detail view or edit form.
// The fields come from src/types.js, so each kind shows the right ones.
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Btn, Card, Chip, Field, Icon, IconBtn, Page, Panel, SiteTile, T, toast, useC, useConfirm } from '../ui';
import { saveEntry, useVault } from '../vault';
import { generatePassword } from '../generator';
import { GROUPS, groupById } from '../groups';
import { strength } from '../strength';
import { TYPES, cardNetwork, fieldErrors, last4, tidy, typeOf } from '../types';
import { useEntryMenu } from './List';
import { ago } from './Home';

const isWeb = (u) => /^https?:\/\//i.test(u || '');
const KEYBOARD = { pin: 'number-pad', digits: 'number-pad', card: 'number-pad', expiry: 'number-pad', phone: 'phone-pad', url: 'url' };

export default function Entry({ go, back, params }) {
  const { entries } = useVault();
  const existing = entries.find((e) => e.id === params.id);
  const [editing, setEditing] = useState(!!params.edit || !params.id);
  if (params.id && !existing) return <Page title="Not found" left={<IconBtn ring icon="chevron-back" label="Back" onPress={back} />}><T>This item was deleted.</T></Page>;
  const type = existing ? typeOf(existing) : TYPES[params.type] ? params.type : 'login';
  if (editing) return <Edit entry={existing} type={type} params={params} onDone={() => (existing ? setEditing(false) : back())} />;
  return type === 'login'
    ? <LoginDetail back={back} entry={existing} onEdit={() => setEditing(true)} />
    : <ItemDetail back={back} entry={existing} type={type} onEdit={() => setEditing(true)} />;
}

// ---------- shared pieces ----------

// Peach pill · black circle · mint pill.
function ActionRow({ left, middle, right }) {
  const c = useC();
  const pill = (a, tone, iconRight) => a ? (
    <Pressable onPress={a.onPress} accessibilityRole="button" accessibilityLabel={a.label}
      style={({ pressed }) => ({ flex: 1, minHeight: 60, borderRadius: 999, backgroundColor: c[tone], flexDirection: iconRight ? 'row-reverse' : 'row',
        alignItems: 'center', gap: 8, paddingHorizontal: 8, opacity: pressed ? 0.7 : 1 })}>
      <View aria-hidden style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: c.fg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={a.icon || 'copy-outline'} size={18} color={c.fg} />
      </View>
      <T weight="600" size={14} style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>{a.text || a.label}</T>
    </Pressable>
  ) : <View style={{ flex: 1 }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {pill(left, 'peach')}
      <Pressable onPress={middle.onPress} accessibilityRole="button" accessibilityLabel={middle.label}
        style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, marginHorizontal: -8, zIndex: 1, backgroundColor: c.ink, borderWidth: 4, borderColor: c.bg,
          alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
        <Icon name={middle.icon} size={20} color="#fff" />
      </Pressable>
      {pill(right, 'mint', true)}
    </View>
  );
}

// A row on the black panel: label, value (hidden until shown if secret), copy / open buttons.
function PanelRow({ f, value, shown, onCopy }) {
  const c = useC();
  if (!value) return null;
  const hidden = (f.secret || f.mask) && !shown;
  const text = !hidden ? value : f.mask ? `•••• ${last4(value)}` : f.kind === 'pin' ? '•'.repeat(value.length) : '••••••••••';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, padding: 12, minHeight: 60, borderRadius: 22, backgroundColor: c.ink2 }}>
      <View style={{ flex: 1 }}>
        <T size={12} color={c.inkMuted}>{f.label}</T>
        <T color="#fff" weight="600" size={hidden && f.kind === 'pin' ? 20 : 15} selectable={!hidden}
          style={{ wordBreak: 'break-all', fontFamily: f.secret && !hidden ? 'monospace' : undefined, letterSpacing: hidden && f.kind === 'pin' ? 4 : 0 }}>{text}</T>
      </View>
      {f.kind === 'url' && isWeb(value) ? <IconBtn dark icon="open-outline" label={`Open ${f.label.toLowerCase()}`} onPress={() => Linking.openURL(value)} /> : null}
      {f.copy ? <IconBtn dark icon="copy-outline" label={`Copy ${f.label.toLowerCase()}`} onPress={onCopy} /> : null}
    </View>
  );
}

// Lavender "49 % >> 49 bits" bar.
function StrengthBar({ s }) {
  const c = useC();
  const pct = Math.min(100, Math.round(s.bits));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Password strength" accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={{ flexDirection: 'row', height: 40, borderRadius: 20, backgroundColor: c.card, overflow: 'hidden', alignItems: 'center' }}>
      <View style={{ width: `${Math.max(pct, 18)}%`, alignSelf: 'stretch', backgroundColor: c.lavender, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
        <T size={13} weight="600">{pct} %</T>
      </View>
      <T size={13} weight="700" style={{ paddingHorizontal: 8 }} aria-hidden>{'>>'}</T>
      <T size={13} muted style={{ flex: 1, textAlign: 'center' }}>{s.bits} bits</T>
    </View>
  );
}

function EditButton({ onEdit }) {
  const c = useC();
  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit"
        style={({ pressed }) => ({ width: 88, height: 88, borderRadius: 44, backgroundColor: c.ink, borderWidth: 6, borderColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
        <Icon name="create-outline" size={28} color="#fff" />
      </Pressable>
    </View>
  );
}

// The card drawn as a card: black, chip, number, name, expiry, network.
function CardFace({ entry, shown }) {
  const c = useC();
  const net = cardNetwork(entry.number);
  return (
    <View accessibilityLabel={`${entry.title}, ${net || 'card'} ending ${last4(entry.number)}`}
      style={{ backgroundColor: c.ink, borderRadius: 26, padding: 20, aspectRatio: 1.586, justifyContent: 'space-between', overflow: 'hidden' }}>
      <View aria-hidden style={{ position: 'absolute', right: -40, top: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: '#e2d6f7', opacity: 0.25 }} />
      <View aria-hidden style={{ position: 'absolute', right: 30, bottom: -60, width: 140, height: 140, borderRadius: 70, backgroundColor: '#cbe7e0', opacity: 0.18 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T color="#fff" weight="600" numberOfLines={1} style={{ flex: 1 }}>{entry.title}</T>
        <T color="#fff" weight="800" size={16} style={{ fontStyle: 'italic' }}>{net}</T>
      </View>
      <View aria-hidden style={{ width: 44, height: 32, borderRadius: 7, backgroundColor: '#f7dcb0' }} />
      <T color="#fff" size={20} weight="600" style={{ fontFamily: 'monospace', letterSpacing: 1 }} selectable={shown}>
        {entry.number ? (shown ? entry.number : `•••• •••• •••• ${last4(entry.number)}`) : 'No number saved'}
      </T>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <T size={10} color={c.inkMuted}>CARD HOLDER</T>
          <T color="#fff" weight="600" numberOfLines={1}>{entry.holder || '—'}</T>
        </View>
        <View>
          <T size={10} color={c.inkMuted}>EXPIRES</T>
          <T color="#fff" weight="600">{entry.expiry || '—'}</T>
        </View>
      </View>
    </View>
  );
}

// ---------- detail screens ----------

function LoginDetail({ back, entry, onEdit }) {
  const c = useC();
  const menu = useEntryMenu();
  const [shown, setShown] = useState(false);
  const s = strength(entry.password);
  const group = groupById(entry.group);
  const more = () => menu.open(entry, [{ label: 'Edit', icon: 'create-outline', onPress: onEdit }]);
  const fields = TYPES.login.fields;

  return (
    <Page eyebrow={group ? `${group.name} login` : 'Login'} title={entry.title}
      left={<IconBtn ring icon="chevron-back" label="Back" onPress={back} />}
      right={<>{entry.broken ? null : <IconBtn icon="ellipsis-horizontal" label="More" onPress={more} />}<SiteTile entry={entry} size={52} /></>}>
      {entry.broken ? <T color={c.bad}>This item could not be opened. It may have been damaged. Use ··· to delete it.</T> : <>
        <ActionRow
          left={entry.username ? { text: 'Username', label: 'Copy username', onPress: () => menu.copy(entry.username, 'Username') } : null}
          middle={{ icon: shown ? 'eye-off' : 'eye', label: shown ? 'Hide password' : 'Show password', onPress: () => setShown(!shown) }}
          right={{ text: 'Password', label: 'Copy password', onPress: () => menu.copy(entry.password, 'Password', true) }} />
        <View style={{ alignItems: 'center', gap: 2 }}>
          <T size={13} muted>Password strength</T>
          <T size={30} weight="500">{s.label}</T>
        </View>
        <StrengthBar s={s} />
        <Panel>
          {fields.map((f) => <PanelRow key={f.k} f={f} value={entry[f.k]} shown={shown} onCopy={() => menu.copy(entry[f.k], f.label, f.secret)} />)}
          <T size={12} color={c.inkMuted} style={{ paddingHorizontal: 12, paddingBottom: 6 }}>Changed {ago(entry.updatedAt).toLowerCase()}</T>
        </Panel>
        <EditButton onEdit={onEdit} />
      </>}
    </Page>
  );
}

function ItemDetail({ back, entry, type, onEdit }) {
  const c = useC();
  const menu = useEntryMenu();
  const [shown, setShown] = useState(false);
  const t = TYPES[type];
  const group = groupById(entry.group);
  const more = () => menu.open(entry, [{ label: 'Edit', icon: 'create-outline', onPress: onEdit }]);
  const copy = (k, what, secret) => menu.copy(k === 'number' ? entry.number.replace(/\s/g, '') : entry[k], what, secret);
  const eye = { icon: shown ? 'eye-off' : 'eye', label: shown ? 'Hide details' : 'Show details', onPress: () => setShown(!shown) };
  const has = (k) => !!entry[k];

  const actions = {
    bank: { left: has('account') && { text: 'A/c no.', label: 'Copy account number', onPress: () => copy('account', 'Account number') },
      middle: eye, right: has('ifsc') && { text: 'IFSC', label: 'Copy IFSC code', onPress: () => copy('ifsc', 'IFSC code') } },
    card: { left: has('number') && { text: 'Number', label: 'Copy card number', onPress: () => copy('number', 'Card number', true) },
      middle: eye, right: has('cvv') && { text: 'CVV', label: 'Copy CVV', onPress: () => copy('cvv', 'CVV', true) } },
    passkey: { left: has('username') && { text: 'Account', label: 'Copy account', onPress: () => copy('username', 'Account') },
      middle: isWeb(entry.url) ? { icon: 'open-outline', label: 'Open website', onPress: () => Linking.openURL(entry.url) } : { icon: 'create-outline', label: 'Edit', onPress: onEdit },
      right: has('recovery') && { text: 'Codes', label: 'Copy recovery codes', onPress: () => copy('recovery', 'Recovery codes', true) } },
    note: { middle: { icon: 'create-outline', label: 'Edit', onPress: onEdit }, right: has('notes') && { text: 'Copy', label: 'Copy note', onPress: () => copy('notes', 'Note', true) } },
  }[type];

  // Fields shown on the card face aren't repeated below it.
  const rows = t.fields.filter((f) => !(type === 'card' && ['number', 'holder', 'expiry'].includes(f.k)) && !(type === 'note'));

  return (
    <Page eyebrow={group ? `${group.name} · ${t.label}` : t.label} title={entry.title}
      left={<IconBtn ring icon="chevron-back" label="Back" onPress={back} />}
      right={<>{entry.broken ? null : <IconBtn icon="ellipsis-horizontal" label="More" onPress={more} />}<SiteTile entry={entry} size={52} /></>}>
      {entry.broken ? <T color={c.bad}>This item could not be opened. It may have been damaged. Use ··· to delete it.</T> : <>
        {type === 'card' ? <CardFace entry={entry} shown={shown} /> : null}
        <ActionRow left={actions.left || null} middle={actions.middle} right={actions.right || null} />

        {type === 'passkey' ? (
          <Card tone="lavender" style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icon name="finger-print" size={26} color={c.fg} />
              <T size={17} weight="600" style={{ flex: 1 }}>Saved in {entry.storedIn || 'your device'}{entry.device ? ` on ${entry.device}` : ''}</T>
            </View>
            <T size={13} muted>To sign in, choose "Use a passkey" on the website and confirm on that device. The passkey itself never leaves it; Kryptiq keeps this record and your recovery codes in case you lose the device.</T>
          </Card>
        ) : null}

        {type === 'note' ? (
          <Panel>
            <View style={{ padding: 14, borderRadius: 22, backgroundColor: c.ink2 }}>
              <T color="#fff" size={16} selectable style={{ lineHeight: 24 }}>{entry.notes || 'Empty note'}</T>
            </View>
            <T size={12} color={c.inkMuted} style={{ padding: 8 }}>Changed {ago(entry.updatedAt).toLowerCase()}</T>
          </Panel>
        ) : (
          <Panel>
            {rows.map((f) => f.kind === 'choice' ? null : (
              <PanelRow key={f.k} f={f} value={entry[f.k]} shown={shown} onCopy={() => copy(f.k, f.label, f.secret)} />
            ))}
            <T size={12} color={c.inkMuted} style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
              {(type === 'bank' || type === 'card') && !shown ? 'PINs and numbers are hidden. Tap the eye to show them. ' : ''}Changed {ago(entry.updatedAt).toLowerCase()}
            </T>
          </Panel>
        )}
        <EditButton onEdit={onEdit} />
      </>}
    </Page>
  );
}

// ---------- edit form ----------

function Edit({ entry, type, params, onDone }) {
  const c = useC();
  const confirm = useConfirm();
  const t = TYPES[type];
  const start = entry ? { ...entry } : { type, title: '', group: params.group || '', favorite: false, password: params.password || '' };
  const [e, setE] = useState(start);
  const [len, setLen] = useState(20);
  const [errors, setErrors] = useState({});
  const set = (k, v) => setE((x) => ({ ...x, [k]: v }));
  const dirty = JSON.stringify(e) !== JSON.stringify(start);

  const gen = (k, l = len) => set(k, generatePassword({ length: l }));

  const cancel = async () => {
    if (dirty && !(await confirm({ title: 'Discard changes?', ok: 'Discard', danger: true }))) return;
    onDone();
  };
  const save = async () => {
    const err = fieldErrors(type, e);
    const title = (e.title || '').trim() || (type === 'login' || type === 'passkey' ? (e.url || '').replace(/^https?:\/\/(www\.)?/i, '').split('/')[0] : '');
    if (!title) err.title = `Enter the ${t.titleLabel.toLowerCase()}.`;
    if (type === 'login' && !e.password) err.password = 'Enter a password, or tap ✦ to make one.';
    setErrors(err);
    if (Object.keys(err).length) return;
    await saveEntry({ ...e, type, title });
    toast('Saved.');
    onDone();
  };

  const field = (f) => {
    if (f.kind === 'choice') {
      return (
        <View key={f.k} style={{ gap: 8 }}>
          <T size={13} weight="600" muted>{f.label}</T>
          <View role="radiogroup" aria-label={f.label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {f.options.map((o) => <Chip key={o} label={o} on={e[f.k] === o} onPress={() => set(f.k, e[f.k] === o ? '' : o)} />)}
          </View>
        </View>
      );
    }
    const input = (
      <Field key={f.k} label={f.label} value={e[f.k] || ''} onChangeText={(v) => set(f.k, tidy(f.kind, v, f.max))} error={errors[f.k]}
        secret={f.secret && f.kind !== 'multiline'} multiline={f.kind === 'multiline'} placeholder={f.placeholder}
        keyboardType={KEYBOARD[f.kind] || 'default'} autoComplete="off" autoCapitalize={f.kind === 'multiline' ? 'sentences' : f.kind === 'caps' ? 'characters' : 'none'}
        maxLength={f.kind === 'pin' ? f.max || 6 : f.kind === 'expiry' ? 5 : undefined}
        right={f.gen ? <IconBtn icon="sparkles-outline" label="Generate a strong password" onPress={() => gen(f.k)} /> : null} />
    );
    if (!f.gen) return input;
    const s = strength(e[f.k]);
    return (
      <Card key={f.k} tone="mint" style={{ padding: 14, marginHorizontal: -4 }}>
        {input}
        {e[f.k] ? <T size={13} weight="700">Strength: {s.label}</T> : <T size={13} muted>Tap ✦ for a strong one</T>}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {[16, 20, 32].map((l, i) => <Chip key={l} tone={['peach', 'lavender', 'card'][i]} label={`${l} chars`} on={len === l && !!e[f.k]} onPress={() => { setLen(l); gen(f.k, l); }} />)}
        </View>
      </Card>
    );
  };

  const pinNote = type === 'bank' || type === 'card';
  return (
    <Page eyebrow={entry ? `Edit ${t.label.toLowerCase()}` : `New ${t.label.toLowerCase()}`} title={entry ? e.title || 'Untitled' : t.label}
      left={<IconBtn ring icon="close" label="Cancel" onPress={cancel} />}
      right={<Btn small kind="primary" label="Save" onPress={save} />}>
      <Card>
        <Field label={t.titleLabel} value={e.title || ''} onChangeText={(v) => set('title', v)} placeholder={t.titlePlaceholder} autoCapitalize="words" error={errors.title} />
        {t.fields.map(field)}
      </Card>
      {pinNote ? <T size={13} muted>Banks ask you never to share PINs or your CVV. Kryptiq keeps them encrypted on this device and shows them only after you unlock. Fill in only what you want to keep.</T> : null}
      {type === 'note' ? null : (
        <Card>
          <T size={13} weight="600" muted>Group</T>
          <View role="radiogroup" aria-label="Group" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="None" on={!e.group} onPress={() => set('group', '')} />
            {GROUPS.map((g, i) => <Chip key={g.id} label={g.name} tone={['mint', 'peach', 'lavender'][i % 3]} on={e.group === g.id} onPress={() => set('group', g.id)} />)}
          </View>
        </Card>
      )}
      {Object.keys(errors).length ? <T color={c.bad} weight="600" accessibilityLiveRegion="polite">Please fix the fields marked in red.</T> : null}
      <Btn kind="primary" label="Save" onPress={save} />
    </Page>
  );
}
