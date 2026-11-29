// Generator: settings on a mint card, the result on a black card, joined by a round "new one" button.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Chip, Icon, IconBtn, Page, T, toast, useC } from '../ui';
import { generatePassword } from '../generator';
import { strength } from '../strength';
import { CLIPBOARD_SECONDS, copySecret } from '../device';

function Line({ label, value }) {
  const c = useC();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <T size={13} muted>{label}</T>
      <T size={13} weight="600">{value}</T>
    </View>
  );
}

export default function Generator({ go, back }) {
  const c = useC();
  const [opts, setOpts] = useState({ length: 20, digits: true, symbols: true });
  const [pw, setPw] = useState(() => generatePassword(opts));
  const s = strength(pw);
  const change = (patch) => { const next = { ...opts, ...patch }; setOpts(next); setPw(generatePassword(next)); };
  const copy = async () => { await copySecret(pw); toast(`Password copied. It clears in ${CLIPBOARD_SECONDS} seconds.`); };
  const kinds = ['letters', opts.digits && 'numbers', opts.symbols && 'symbols'].filter(Boolean).join(', ');

  return (
    <Page eyebrow="Strength of this password" title={`${s.label}`}
      left={back ? <IconBtn ring icon="chevron-back" label="Back" onPress={back} /> : null}>
      <View>
        <View style={{ backgroundColor: c.mint, borderRadius: 30, padding: 18, paddingBottom: 34, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T size={13} weight="600" style={{ flex: 1 }}>Length</T>
            <Chip tone="peach" label="Numbers" on={opts.digits} role="checkbox" onPress={() => change({ digits: !opts.digits })} />
            <Chip tone="lavender" label="Symbols" on={opts.symbols} role="checkbox" onPress={() => change({ symbols: !opts.symbols })} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <IconBtn ring icon="remove" label="Shorter" onPress={() => change({ length: Math.max(8, opts.length - 1) })} />
            <IconBtn ring icon="add" label="Longer" onPress={() => change({ length: Math.min(64, opts.length + 1) })} />
            <View style={{ flex: 1 }} />
            <T size={36} weight="500" accessibilityLabel={`Length ${opts.length} characters`}>{opts.length}</T>
            <T size={12} muted>chars</T>
          </View>
        </View>

        <Pressable onPress={() => setPw(generatePassword(opts))} accessibilityRole="button" accessibilityLabel="Make a new password"
          style={({ pressed }) => ({ alignSelf: 'center', width: 72, height: 72, borderRadius: 36, marginVertical: -26, zIndex: 2, backgroundColor: c.ink,
            borderWidth: 6, borderColor: c.bg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
          <Icon name="refresh" size={26} color="#fff" />
        </Pressable>

        <View style={{ backgroundColor: c.ink, borderRadius: 30, padding: 18, paddingTop: 34, gap: 14 }}>
          <T size={13} color={c.inkMuted} weight="600">Your password</T>
          <T color="#fff" size={22} weight="600" selectable style={{ fontFamily: 'monospace', wordBreak: 'break-all', lineHeight: 30 }} accessibilityLabel={`Generated password: ${pw}`}>{pw}</T>
          <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel="Copy password"
            style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#2c2c2f', borderRadius: 999,
              paddingHorizontal: 16, minHeight: 40, opacity: pressed ? 0.7 : 1 })}>
            <Icon name="copy-outline" size={16} color="#fff" />
            <T color="#fff" size={13} weight="600">Copy</T>
          </Pressable>
        </View>
      </View>

      <View>
        <Line label="Strength" value={`${s.label} · ${s.bits} bits`} />
        <Line label="Made of" value={kinds} />
        <Line label="Look-alike letters" value="Left out (l, I, O, 0, 1)" />
      </View>

      <Pressable onPress={() => go('entry', { edit: true, password: pw }, 'home')} accessibilityRole="button" accessibilityLabel="Save as a new password"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', backgroundColor: c.ink, borderRadius: 999, padding: 6, minHeight: 64, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }} aria-hidden>
          <Icon name="key" size={22} color={c.fg} />
        </View>
        <T color="#fff" weight="600" style={{ flex: 1, textAlign: 'center' }}>Save as new  {'>>'}</T>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#2c2c2f', alignItems: 'center', justifyContent: 'center' }} aria-hidden>
          <Icon name="add" size={22} color="#fff" />
        </View>
      </Pressable>
    </Page>
  );
}
