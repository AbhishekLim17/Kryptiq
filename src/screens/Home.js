// Home: greeting, how many passwords, Generate / Add, a chart of groups, and recently changed logins.
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Card, Chip, Icon, IconBtn, Page, Panel, PillAction, SiteTile, T, useC, useSheet } from '../ui';
import { lock, useVault } from '../vault';
import { GROUPS } from '../groups';
import { securityIssues, strength } from '../strength';
import { TYPES, TYPE_ORDER, subtitle, typeOf } from '../types';

const WEEK = 7 * 24 * 3600 * 1000;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
export const ago = (t) => {
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString();
};

// Bars: one per group. Grey = all logins in it, black = the strong ones.
function GroupChart({ logins, go }) {
  const c = useC();
  const bars = [...GROUPS.map((g) => ({ id: g.id, name: g.name, list: logins.filter((e) => e.group === g.id) })),
    { id: '', name: 'Other', list: logins.filter((e) => !e.group) }].filter((b) => b.list.length).slice(0, 7);
  const max = Math.max(1, ...bars.map((b) => b.list.length));
  const H = 150;
  const strong = logins.filter((e) => strength(e.password).level >= 3).length;
  const health = logins.length ? Math.round((strong / logins.length) * 100) : 100;

  return (
    <Card tone="mint" style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="pie-chart-outline" size={18} color={c.fg} />
        <T weight="600" style={{ flex: 1 }}>Your groups</T>
        <Chip tone="lavender" label={`Health ${health}%`} role="button" onPress={() => go('security', {}, 'security')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ height: H, justifyContent: 'space-between', paddingBottom: 18 }} aria-hidden>
          {[max, Math.round(max / 2), 0].map((v, i) => <T key={i} size={11} muted>{v}</T>)}
        </View>
        <View style={{ flex: 1, height: H }}>
          <View aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: 6, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#5c5c6366' }} />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around' }}>
            {bars.map((b) => {
              const s = b.list.filter((e) => strength(e.password).level >= 3).length;
              const full = Math.max(28, ((H - 26) * b.list.length) / max);
              return (
                <Pressable key={b.name} onPress={() => go('list', { filter: b.id ? { kind: 'group', id: b.id } : { kind: 'all' } })}
                  accessibilityRole="button" accessibilityLabel={`${b.name}: ${b.list.length} passwords, ${s} strong`}
                  style={{ alignItems: 'center', flex: 1, maxWidth: 52, gap: 4 }}>
                  <View style={{ width: 30, height: full, borderRadius: 15, backgroundColor: '#ffffff99', justifyContent: 'flex-end' }}>
                    {s ? (
                      <View style={{ height: Math.max(28, (full * s) / b.list.length), borderRadius: 15, backgroundColor: c.ink, alignItems: 'center', paddingTop: 6 }}>
                        <T size={10} weight="700" color="#fff">{s}</T>
                      </View>
                    ) : null}
                  </View>
                  <T size={10} weight="600" numberOfLines={1}>{b.name}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center' }} aria-hidden>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 22, height: 8, borderRadius: 4, backgroundColor: c.ink }} /><T size={11} muted>Strong</T></View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 22, height: 8, borderRadius: 4, backgroundColor: '#ffffffcc' }} /><T size={11} muted>All</T></View>
      </View>
    </Card>
  );
}

export default function Home({ go }) {
  const c = useC();
  const { entries, email } = useVault();
  const sheet = useSheet();
  const logins = useMemo(() => entries.filter((e) => typeOf(e) === 'login' && !e.broken), [entries]);
  const count = (t) => entries.filter((e) => typeOf(e) === t).length;
  const [now] = useState(Date.now);
  const fresh = entries.filter((e) => now - (e.updatedAt || 0) < WEEK).length;
  const issues = useMemo(() => securityIssues(entries).length, [entries]);
  const recent = entries.filter((e) => typeOf(e) !== 'note' && !e.broken).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 3);
  const addNew = () => sheet({
    title: 'What do you want to save?',
    actions: TYPE_ORDER.map((t) => ({ label: TYPES[t].label, icon: TYPES[t].icon, onPress: () => go('entry', { edit: true, type: t }) })),
  });

  return (
    <Page left={(
      <View>
        <T size={18} weight="700">Hey there!</T>
        <T size={13} muted>{greeting()} 👋</T>
      </View>
    )} right={<>
      <IconBtn ring icon="lock-closed-outline" label="Lock now" onPress={lock} />
      <Pressable onPress={() => go('settings', {}, 'menu')} accessibilityRole="button" accessibilityLabel="Settings"
        style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: c.fg }}>
        <T size={20} weight="700">{(email[0] || 'K').toUpperCase()}</T>
      </Pressable>
    </>}>
      <View style={{ gap: 2 }}>
        <T size={13} muted>Passwords saved</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <T size={44} weight="500" role="heading" aria-level={1}>{logins.length}<T size={26} weight="500" muted> {logins.length === 1 ? 'login' : 'logins'}</T></T>
          <T size={12} weight="600" muted>{[fresh ? `+ ${fresh} this week` : '', issues ? `${issues} to fix` : 'All safe'].filter(Boolean).join(' · ')}</T>
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <PillAction outlined icon="sparkles-outline" label="Generate" onPress={() => go('generator')} style={{ marginRight: -10 }} />
        <View aria-hidden style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.bg, zIndex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="swap-horizontal" size={22} color={c.fg} />
        </View>
        <PillAction iconRight icon="add" label="Add new" onPress={addNew} style={{ marginLeft: -10 }} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TYPE_ORDER.filter((t) => t !== 'login').map((t) => (
          <Pressable key={t} onPress={() => go('list', { filter: { kind: 'type', id: t } })} accessibilityRole="button" accessibilityLabel={`${TYPES[t].plural}, ${count(t)}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 14, minHeight: 46, borderRadius: 999, backgroundColor: c[TYPES[t].tone], opacity: pressed ? 0.7 : 1 })}>
            <View aria-hidden style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: c.fg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={TYPES[t].icon} size={16} color={c.fg} />
            </View>
            <T weight="600" size={14}>{TYPES[t].plural}</T>
            <T weight="700" size={14} muted>{count(t)}</T>
          </Pressable>
        ))}
      </ScrollView>

      {logins.length ? <GroupChart logins={logins} go={go} /> : (
        <Card tone="mint" style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Icon name="key-outline" size={36} color={c.fg} />
          <T size={18} weight="600">No passwords yet</T>
          <T muted style={{ textAlign: 'center' }}>Tap "Add new", or bring over everything Chrome has saved from Tools → Import.</T>
          <Chip tone="lavender" role="button" label="Import from Chrome" onPress={() => go('settings', {}, 'menu')} />
        </Card>
      )}

      {recent.length ? (
        <Panel>
          <T size={13} color={c.inkMuted} weight="600" style={{ paddingHorizontal: 10, paddingTop: 6 }} role="heading" aria-level={2}>Recently changed</T>
          {recent.map((e) => {
            const right = typeOf(e) === 'login' ? strength(e.password).label : TYPES[typeOf(e)].label;
            return (
              <Pressable key={e.id} onPress={() => go('entry', { id: e.id })} accessibilityRole="button" accessibilityLabel={`${e.title}, ${subtitle(e)}, ${right}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, minHeight: 64, borderRadius: 22, backgroundColor: pressed ? '#2a2a2d' : c.ink2 })}>
                <SiteTile entry={e} dark size={42} />
                <View style={{ flex: 1 }}>
                  <T color="#fff" weight="600" numberOfLines={1}>{e.title}</T>
                  {subtitle(e) ? <T size={12} color={c.inkMuted} numberOfLines={1}>{subtitle(e)}</T> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T color="#fff" weight="600" size={13}>{right}</T>
                  <T size={11} color={c.inkMuted}>{ago(e.updatedAt)}</T>
                </View>
              </Pressable>
            );
          })}
          <Pressable onPress={() => go('list', { filter: { kind: 'all' } })} accessibilityRole="button" accessibilityLabel="View all passwords"
            style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, minHeight: 40 }}>
            <T size={13} color={c.inkMuted} weight="600">View all</T>
            <Icon name="chevron-down" size={14} color={c.inkMuted} />
          </Pressable>
        </Panel>
      ) : null}
    </Page>
  );
}
