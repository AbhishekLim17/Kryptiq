// Tools tab: tiles for everything that isn't on Home.
import { Pressable, View } from 'react-native';
import { Icon, Page, T, useC } from '../ui';
import { useVault } from '../vault';
import { TYPES, TYPE_ORDER, typeOf } from '../types';

function Tile({ icon, label, sub, tone, onPress }) {
  const c = useC();
  const dark = tone === 'ink';
  const bg = { mint: c.mint, lavender: c.lavender, peach: c.peach, card: c.card, ink: c.ink }[tone];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sub ? `${label}, ${sub}` : label}
      style={({ pressed }) => ({ width: '48%', flexGrow: 1, minHeight: 140, borderRadius: 30, backgroundColor: bg, padding: 16, justifyContent: 'space-between', opacity: pressed ? 0.75 : 1 })}>
      <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: dark ? '#fff' : c.fg, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
        <Icon name={icon} size={20} color={dark ? '#fff' : c.fg} />
      </View>
      <View>
        <T size={17} weight="600" color={dark ? '#fff' : c.fg}>{label}</T>
        {sub ? <T size={12} color={dark ? c.inkMuted : c.muted}>{sub}</T> : null}
      </View>
    </Pressable>
  );
}

export default function Tools({ go }) {
  const { entries } = useVault();
  const count = (t) => entries.filter((e) => typeOf(e) === t).length;
  return (
    <Page eyebrow="Everything else" title="Tools">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {TYPE_ORDER.map((t) => (
          <Tile key={t} tone={TYPES[t].tone} icon={TYPES[t].icon} label={TYPES[t].plural} sub={`${count(t)} saved`}
            onPress={() => go('list', { filter: { kind: 'type', id: t } })} />
        ))}
        <Tile tone="card" icon="sparkles-outline" label="Generator" sub="Strong passwords" onPress={() => go('generator')} />
        <Tile tone="card" icon="star-outline" label="Favourites" onPress={() => go('list', { filter: { kind: 'favorites' } })} />
        <Tile tone="card" icon="download-outline" label="Import" sub="From Chrome" onPress={() => go('settings')} />
        <Tile tone="ink" icon="settings-outline" label="Settings" sub="Lock, backup, password" onPress={() => go('settings')} />
      </View>
    </Page>
  );
}
