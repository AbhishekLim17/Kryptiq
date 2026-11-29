// Security tab: how healthy the vault is, and which logins to fix (weak or reused passwords).
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Page, Panel, SiteTile, T, useC } from '../ui';
import { useVault } from '../vault';
import { securityIssues, strength } from '../strength';

function Stat({ tone, label, value, icon }) {
  const c = useC();
  return (
    <View style={{ flex: 1, minHeight: 60, borderRadius: 999, backgroundColor: c[tone], flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: c.fg, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
        <Icon name={icon} size={18} color={c.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <T size={18} weight="700">{value}</T>
        <T size={12} weight="600">{label}</T>
      </View>
    </View>
  );
}

export default function Security({ go }) {
  const c = useC();
  const { entries } = useVault();
  const logins = useMemo(() => entries.filter((e) => e.type !== 'note' && e.password && !e.broken), [entries]);
  const issues = useMemo(() => securityIssues(entries), [entries]);
  const weak = issues.filter((i) => i.reasons.some((r) => r.startsWith('Weak') || r.startsWith('Easy'))).length;
  const reused = issues.filter((i) => i.reasons.some((r) => r.startsWith('Password used') || r.startsWith('Same PIN'))).length;
  const strong = logins.filter((e) => strength(e.password).level >= 3).length;
  const pct = logins.length ? Math.round((strong / logins.length) * 100) : 100;

  return (
    <Page eyebrow="Vault health" title="Security">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Stat tone="peach" icon="alert-outline" value={weak} label="Weak" />
        <View aria-hidden style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.ink, marginHorizontal: -8, zIndex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: c.bg }}>
          <Icon name="shield-checkmark" size={20} color="#fff" />
        </View>
        <Stat tone="mint" icon="copy-outline" value={reused} label="Reused" />
      </View>

      <View style={{ alignItems: 'center', gap: 2, paddingTop: 4 }}>
        <T size={13} muted>Strong passwords</T>
        <T size={30} weight="500">{strong} <T size={16} muted>of {logins.length}</T></T>
      </View>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T size={12} muted>Left to fix</T>
          <T size={12} weight="600">{issues.length} {issues.length === 1 ? 'login' : 'logins'}</T>
        </View>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} accessibilityLabel="Strong passwords"
          style={{ flexDirection: 'row', height: 40, borderRadius: 20, backgroundColor: c.card, overflow: 'hidden', alignItems: 'center' }}>
          <View style={{ width: `${Math.max(pct, 18)}%`, alignSelf: 'stretch', backgroundColor: c.lavender, borderRadius: 20, justifyContent: 'center', alignItems: 'center' }}>
            <T size={13} weight="600">{pct} %</T>
          </View>
          <T size={13} weight="700" style={{ paddingHorizontal: 8 }} aria-hidden>{'>>'}</T>
          <T size={13} weight="600" muted style={{ flex: 1, textAlign: 'center' }}>{100 - pct} %</T>
        </View>
      </View>

      <Panel>
        <T size={13} color={c.inkMuted} weight="600" style={{ paddingHorizontal: 10, paddingTop: 6 }} role="heading" aria-level={2}>
          {issues.length ? 'Fix these' : 'Nothing to fix'}
        </T>
        {issues.length ? issues.map(({ entry: e, reasons }) => (
          <Pressable key={e.id} onPress={() => go('entry', { id: e.id }, 'home')} accessibilityRole="button" accessibilityLabel={`${e.title}, ${reasons.join(', ')}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, minHeight: 64, borderRadius: 22, backgroundColor: pressed ? '#2a2a2d' : c.ink2 })}>
            <SiteTile entry={e} dark size={42} />
            <View style={{ flex: 1 }}>
              <T color="#fff" weight="600" numberOfLines={1}>{e.title}</T>
              <T size={12} color={c.peach} numberOfLines={1}>{reasons.join(' · ')}</T>
            </View>
            <Icon name="chevron-forward" size={18} color={c.inkMuted} />
          </Pressable>
        )) : (
          <View style={{ padding: 14, gap: 4 }}>
            <T color="#fff" weight="600">Your passwords are strong and your PINs are hard to guess.</T>
            <T size={13} color={c.inkMuted}>Kryptiq checks for weak or reused passwords, and for easy PINs (like 1234 or a birth year) or the same PIN at two banks.</T>
          </View>
        )}
      </Panel>
      {issues.length ? <T size={13} muted>Change it at the bank or website first, then update it here. Use Generate for a strong password; pick PINs that aren't dates or patterns.</T> : null}
    </Page>
  );
}
