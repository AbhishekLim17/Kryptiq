// Shared look: light grey ground, black panels, mint / lavender / peach pills, round outlined buttons.
import { createContext, useContext, useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { domainOf } from './groups';
import { usePref } from './prefs';

const LIGHT = {
  bg: '#efefef', card: '#ffffff', fg: '#111111', muted: '#5c5c63', line: '#dedede',
  ink: '#0e0e0e', ink2: '#1f1f21', ink3: '#2c2c2f', onInk: '#ffffff', inkMuted: '#a6a6ad',
  mint: '#cbe7e0', lavender: '#e2d6f7', peach: '#f7dcb0',
  accent: '#111111', bad: '#b3261e', good: '#1b7a47', warn: '#8a5300', field: '#ffffff', btn: '#0e0e0e', onBtn: '#ffffff',
};
// Same layout at night: the "black" panels become raised grey ones, the pastels go deep.
const DARK = {
  bg: '#0e0e10', card: '#1b1b1e', fg: '#f2f2f3', muted: '#a3a3ab', line: '#323237',
  ink: '#2a2a2f', ink2: '#36363c', ink3: '#45454c', onInk: '#ffffff', inkMuted: '#b4b4bb',
  mint: '#1d3b34', lavender: '#2e2742', peach: '#3e2f1b',
  accent: '#f2f2f3', bad: '#ff8a80', good: '#5fd39a', warn: '#f0b14a', field: '#1b1b1e', btn: '#f2f2f3', onBtn: '#111111',
};
const c = { ...LIGHT };
export const useC = () => c;

// Light, dark, or whatever the phone/PC is set to. Every style reads `c` while drawing,
// so swapping its values and re-rendering from the top repaints the whole app.
export function useTheme() {
  const [mode, setMode] = usePref('theme', 'light');
  const system = useColorScheme();
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  Object.assign(c, dark ? DARK : LIGHT);
  return { mode, setMode, dark };
}
export const Icon = Ionicons;
export const MAX_W = 560;

export function T({ style, muted, size = 15, weight, color, children, ...p }) {
  return <Text {...p} style={[{ color: color || (muted ? c.muted : c.fg), fontSize: size, fontWeight: weight, letterSpacing: size >= 28 ? -0.5 : 0 }, style]}>{children}</Text>;
}

// Pill button. kinds: primary (black), plain (white, outlined), danger, link.
export function Btn({ label, onPress, kind = 'plain', icon, disabled, style, small }) {
  const fg = kind === 'primary' ? c.onBtn : kind === 'danger' ? c.bad : c.fg;
  const bg = kind === 'primary' ? c.btn : kind === 'link' ? 'transparent' : c.card;
  const border = kind === 'primary' || kind === 'link' ? 'transparent' : kind === 'danger' ? c.bad : c.fg;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [{ backgroundColor: bg, borderWidth: 1.5, borderColor: border, borderRadius: 999, minHeight: small ? 40 : 54,
        paddingHorizontal: small ? 14 : 22, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }, style]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 14 : 16 }}>{label}</Text>
    </Pressable>
  );
}

// Round button. `ring` = outlined circle (the header style). `dark` = for use on black panels.
export function IconBtn({ icon, label, onPress, color, ring, dark, size = 20, box = 44 }) {
  const fg = color || (dark ? c.onInk : c.fg);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center',
        borderWidth: ring ? 1.5 : 0, borderColor: dark ? '#ffffff55' : c.fg, backgroundColor: ring && !dark ? c.card : 'transparent', opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={size} color={fg} />
    </Pressable>
  );
}

// Circle with an icon inside a pill (the "Transfer ↑" look).
export const Ring = ({ icon, dark, size = 40 }) => (
  <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: dark ? '#fff' : c.fg, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={icon} size={size * 0.45} color={dark ? '#fff' : c.fg} />
  </View>
);

// Big pill with a ringed icon at one end, like the wallet's Transfer / Receive buttons.
export function PillAction({ label, icon, onPress, tone = 'card', iconRight, outlined, style }) {
  const bg = { card: c.card, mint: c.mint, peach: c.peach, lavender: c.lavender }[tone];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [{ flex: 1, minHeight: 60, borderRadius: 999, backgroundColor: bg, borderWidth: outlined ? 2 : 0, borderColor: c.fg,
        flexDirection: iconRight ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, opacity: pressed ? 0.7 : 1 }, style]}>
      <Ring icon={icon} />
      <T weight="600" style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>{label}</T>
    </Pressable>
  );
}

// Labelled text field.
export function Field({ label, value, onChangeText, secret, error, right, multiline, ...p }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="600" muted>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.field, borderWidth: 1.5, borderColor: error ? c.bad : c.line, borderRadius: 18, paddingLeft: 16 }}>
        <TextInput value={value} onChangeText={onChangeText} accessibilityLabel={label} secureTextEntry={secret && !shown}
          autoCapitalize="none" autoCorrect={false} spellCheck={false} placeholderTextColor="#85858c" multiline={multiline}
          style={{ flex: 1, minHeight: multiline ? 120 : 50, color: c.fg, fontSize: 16, paddingVertical: 12, textAlignVertical: multiline ? 'top' : 'center', outlineStyle: 'none' }} {...p} />
        {secret ? <IconBtn icon={shown ? 'eye-off-outline' : 'eye-outline'} label={shown ? `Hide ${label}` : `Show ${label}`} onPress={() => setShown(!shown)} color={c.muted} /> : null}
        {right}
      </View>
      {error ? <T size={13} color={c.bad} accessibilityLiveRegion="polite">{error}</T> : null}
    </View>
  );
}

export function SearchBox({ value, onChangeText, placeholder = 'Search', autoFocus }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 999, paddingHorizontal: 16, gap: 8, borderWidth: 1.5, borderColor: c.line }}>
      <Icon name="search" size={17} color={c.muted} />
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} accessibilityLabel={placeholder} autoFocus={autoFocus}
        autoCapitalize="none" autoCorrect={false} placeholderTextColor="#85858c" returnKeyType="search"
        style={{ flex: 1, minHeight: 48, color: c.fg, fontSize: 16, outlineStyle: 'none' }} />
      {value ? <IconBtn icon="close-circle" label="Clear search" onPress={() => onChangeText('')} color={c.muted} size={18} /> : null}
    </View>
  );
}

// A page: a row of round buttons, then a small label and a big title on the left.
export function Page({ title, eyebrow, left, right, children, footer, bottomGap = 130 }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <ScrollView role="main" keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 18, paddingBottom: bottomGap + insets.bottom, gap: 16, maxWidth: MAX_W, width: '100%', alignSelf: 'center' }}>
        {left || right ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 }}>
            {left}<View style={{ flex: 1 }} />{right}
          </View>
        ) : null}
        {title ? (
          <View style={{ gap: 2 }}>
            {eyebrow ? <T size={13} muted>{eyebrow}</T> : null}
            <T size={32} weight="500" role="heading" aria-level={1} numberOfLines={2}>{title}</T>
          </View>
        ) : null}
        {children}
      </ScrollView>
      {footer}
    </View>
  );
}

export function Card({ children, style, tone }) {
  const bg = { mint: c.mint, lavender: c.lavender, peach: c.peach }[tone] || c.card;
  return <View style={[{ backgroundColor: bg, borderRadius: 28, padding: 18, gap: 12 }, style]}>{children}</View>;
}

// Black panel with rounded rows inside (the coin list look).
export function Panel({ children, style }) {
  return <View style={[{ backgroundColor: c.ink, borderRadius: 30, padding: 10, gap: 8 }, style]}>{children}</View>;
}

export function Msg({ text, tone = 'bad' }) {
  if (!text) return null;
  return <T color={tone === 'good' ? c.good : c.bad} weight="600" accessibilityLiveRegion="polite">{text}</T>;
}

// Small rounded tag / toggle. tone: white, mint, lavender, peach. `on` = selected (white with outline).
export function Chip({ label, on, onPress, tone, role = 'radio' }) {
  const bg = on ? c.ink : { mint: c.mint, lavender: c.lavender, peach: c.peach }[tone] || c.card;
  return (
    <Pressable onPress={onPress} accessibilityRole={role} aria-checked={on} accessibilityLabel={label}
      style={({ pressed }) => ({ minHeight: 38, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: bg, opacity: pressed ? 0.7 : 1 })}>
      <T weight="600" size={13} color={on ? c.onInk : c.fg}>{label}</T>
    </Pressable>
  );
}

// The site's mark: a circle with its first letter, or its real icon if turned on in Settings.
export function SiteTile({ entry, size = 40, dark }) {
  const [icons] = usePref('siteIcons', false);
  const [failed, setFailed] = useState(false);
  const domain = domainOf(entry.url);
  const glyph = { note: 'document-text-outline', card: 'card-outline', passkey: 'finger-print-outline' }[entry.type];
  const box = { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' };
  if (icons && domain && !failed && entry.type !== 'note' && entry.type !== 'card') {
    return (
      <View style={[box, { backgroundColor: '#fff' }]} aria-hidden>
        <Image source={{ uri: `https://icons.duckduckgo.com/ip3/${domain}.ico` }} style={{ width: size * 0.56, height: size * 0.56 }} onError={() => setFailed(true)} />
      </View>
    );
  }
  return (
    <View style={[box, dark ? { backgroundColor: c.ink3 } : { backgroundColor: c.card, borderWidth: 1.5, borderColor: c.fg }]} aria-hidden>
      {glyph ? <Icon name={glyph} size={size * 0.48} color={dark ? '#fff' : c.fg} />
        : <Text style={{ color: dark ? '#fff' : c.fg, fontWeight: '700', fontSize: size * 0.42 }}>{(entry.title?.[0] || '?').toUpperCase()}</Text>}
    </View>
  );
}

// Big glowing mark at the top of the sign-in and unlock screens.
export function Hero({ icon, eyebrow, title }) {
  return (
    <View style={{ gap: 18, paddingTop: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color="#fff" />
        </View>
        <T size={16} weight="700" style={{ letterSpacing: 4 }}>KRYPTIQ</T>
      </View>
      <View style={{ gap: 2 }}>
        {eyebrow ? <T size={13} muted>{eyebrow}</T> : null}
        <T size={34} weight="500" role="heading" aria-level={1}>{title}</T>
      </View>
    </View>
  );
}

// Short message near the bottom ("Copied…"). One at a time.
let showToast = () => {};
export const toast = (text) => showToast(text);
export function Toast() {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  useEffect(() => {
    let timer;
    showToast = (t) => { setText(t); clearTimeout(timer); timer = setTimeout(() => setText(''), 2500); };
    return () => clearTimeout(timer);
  }, []);
  if (!text) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: 120 + insets.bottom, alignItems: 'center' }}>
      <View style={{ backgroundColor: c.ink, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 }} accessibilityLiveRegion="polite">
        <T color="#fff" weight="600">{text}</T>
      </View>
    </View>
  );
}

// Dialogs: confirm({title, message, ok, danger, alert}) → Promise<boolean>; sheet({title, actions}) for "…" menus.
const DialogCtx = createContext(null);
export const useConfirm = () => useContext(DialogCtx).confirm;
export const useSheet = () => useContext(DialogCtx).sheet;

export function DialogProvider({ children }) {
  const insets = useSafeAreaInsets();
  const [ask, setAsk] = useState(null);
  const [menu, setMenu] = useState(null);
  const confirm = (opts) => new Promise((resolve) => setAsk({ ...opts, resolve }));
  const done = (v) => { ask.resolve(v); setAsk(null); };
  const pick = (a) => { setMenu(null); a?.onPress(); };
  return (
    <DialogCtx.Provider value={{ confirm, sheet: setMenu }}>
      {children}
      {/* Mounted only while open: on the web a closing Modal can leave an invisible layer that blocks taps. */}
      {ask ? <Modal visible transparent animationType="fade" onRequestClose={() => done(false)}>
        <View style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 24 }}>
          <View accessibilityViewIsModal role="dialog" aria-label={ask.title} style={{ backgroundColor: c.card, borderRadius: 30, padding: 22, gap: 14, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <T size={20} weight="600" role="heading" aria-level={2}>{ask.title}</T>
            {ask.message ? <T muted>{ask.message}</T> : null}
            <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
              {ask.alert ? null : <Btn small label="Cancel" onPress={() => done(false)} />}
              <Btn small label={ask.ok || 'OK'} kind={ask.danger ? 'danger' : 'primary'} onPress={() => done(true)} />
            </View>
          </View>
        </View>
      </Modal> : null}
      {menu ? <Modal visible transparent animationType="fade" onRequestClose={() => pick(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#0007' }} onPress={() => pick(null)} accessibilityLabel="Close menu" accessibilityRole="button" />
        <View accessibilityViewIsModal role="dialog" aria-label={menu.title} style={{ backgroundColor: c.ink, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingBottom: 14 + insets.bottom, paddingTop: 10 }}>
          <View style={{ maxWidth: MAX_W, width: '100%', alignSelf: 'center', paddingHorizontal: 12, gap: 6 }}>
            <T size={13} color={c.inkMuted} weight="600" style={{ textAlign: 'center', padding: 8 }} numberOfLines={1}>{menu.title}</T>
            {menu.actions.map((a) => (
              <Pressable key={a.label} onPress={() => pick(a)} accessibilityRole="button" accessibilityLabel={a.label}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, minHeight: 54, borderRadius: 20, backgroundColor: pressed ? c.ink3 : c.ink2 })}>
                <Icon name={a.icon} size={20} color={a.danger ? '#ff8a80' : '#fff'} />
                <T size={16} color={a.danger ? '#ff8a80' : '#fff'}>{a.label}</T>
              </Pressable>
            ))}
            <Btn label="Cancel" onPress={() => pick(null)} style={{ marginTop: 6 }} />
          </View>
        </View>
      </Modal> : null}
    </DialogCtx.Provider>
  );
}

// Black bar at the bottom: two side tabs and a raised white circle for Home.
export function BottomBar({ tabs, active, onChange }) {
  const insets = useSafeAreaInsets();
  const [left, center, right] = tabs;
  const side = (t) => (
    <Pressable key={t.id} onPress={() => onChange(t.id)} role="tab" aria-selected={active === t.id} accessibilityLabel={t.label}
      style={({ pressed }) => ({ width: 64, height: 56, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Icon name={t.icon} size={26} color="#fff" />
      <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 4, backgroundColor: active === t.id ? '#fff' : 'transparent' }} />
    </Pressable>
  );
  return (
    <View role="navigation" aria-label="Sections" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <View role="tablist" style={{ backgroundColor: c.ink, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingBottom: insets.bottom + 6, paddingTop: 10,
        flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', maxWidth: MAX_W + 40, width: '100%', alignSelf: 'center' }}>
        {side(left)}
        <Pressable onPress={() => onChange(center.id)} role="tab" aria-selected={active === center.id} accessibilityLabel={center.label}
          style={({ pressed }) => ({ width: 76, height: 76, borderRadius: 38, marginTop: -34, backgroundColor: '#fff', borderWidth: 6, borderColor: c.ink,
            alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
          <Icon name={center.icon} size={26} color="#111" />
        </Pressable>
        {side(right)}
      </View>
    </View>
  );
}
