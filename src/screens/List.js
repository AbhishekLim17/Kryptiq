// A list of logins (all, by group, favourites) or of secure notes, on a black panel.
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Chip, IconBtn, Page, Panel, SearchBox, SiteTile, T, toast, useC, useConfirm, useSheet } from '../ui';
import { deleteEntry, saveEntry, useVault } from '../vault';
import { CLIPBOARD_SECONDS, copySecret } from '../device';
import { GROUPS } from '../groups';
import { TYPES, subtitle, typeOf } from '../types';
import { ago } from './Home';

export const matches = (e, q) => !q || [e.title, e.url, e.username, e.holder, e.ifsc, e.storedIn].some((f) => f?.toLowerCase().includes(q));
const isWeb = (u) => /^https?:\/\//i.test(u || '');
const EMPTY = {
  login: 'Nothing here yet.',
  bank: 'No bank accounts yet. Keep account numbers, IFSC, customer ID, net banking password, MPIN, UPI PIN and ATM PIN here.',
  card: 'No cards yet. Keep card number, expiry, CVV and PIN here.',
  passkey: 'No passkeys yet. Note down where each passkey is saved and keep its recovery codes here.',
  note: 'No secure notes yet. Keep Wi-Fi passwords, recovery codes and licence keys here.',
};

// The "…" menu, shared with the detail screen.
export function useEntryMenu() {
  const sheet = useSheet();
  const confirm = useConfirm();
  const copy = async (text, what, secret) => {
    await copySecret(text);
    toast(secret ? `${what} copied. It clears in ${CLIPBOARD_SECONDS} seconds.` : `${what} copied.`);
  };
  const remove = async (e) => {
    if (!(await confirm({ title: `Delete "${e.title}"?`, message: 'It is removed from all your devices. This can\'t be undone.', ok: 'Delete', danger: true }))) return false;
    await deleteEntry(e.id);
    toast('Deleted.');
    return true;
  };
  const favourite = (e) => { saveEntry({ ...e, favorite: !e.favorite }); toast(e.favorite ? 'Removed from Favourites.' : 'Added to Favourites.'); };
  const open = (e, extra = []) => sheet({
    title: e.title,
    actions: [
      ...extra,
      // The first few copyable fields this kind of item has (username, password, account no., CVV…).
      ...TYPES[typeOf(e)].fields.filter((f) => f.copy && e[f.k]).slice(0, 4).map((f) => ({
        label: `Copy ${f.label.replace(/ \(.*\)$/, '').toLowerCase()}`, icon: f.secret ? 'key-outline' : 'copy-outline',
        onPress: () => copy(f.k === 'number' ? e.number.replace(/\s/g, '') : e[f.k], f.label.replace(/ \(.*\)$/, ''), f.secret),
      })),
      typeOf(e) === 'note' && e.notes && { label: 'Copy note', icon: 'copy-outline', onPress: () => copy(e.notes, 'Note', true) },
      isWeb(e.url) && { label: 'Open website', icon: 'open-outline', onPress: () => Linking.openURL(e.url) },
      e.type !== 'note' && { label: e.favorite ? 'Remove from Favourites' : 'Add to Favourites', icon: e.favorite ? 'star' : 'star-outline', onPress: () => favourite(e) },
      { label: 'Delete', icon: 'trash-outline', danger: true, onPress: () => remove(e) },
    ].filter(Boolean),
  });
  return { open, copy, remove, favourite };
}

// params.filter: {kind: 'type', id} (a kind of item), {kind: 'group', id} (logins in a group), {kind: 'favorites'}, {kind: 'all'} (logins).
export default function List({ go, back, params }) {
  const c = useC();
  const { entries } = useVault();
  const start = params.filter || { kind: 'all' };
  const favs = start.kind === 'favorites';
  const type = start.kind === 'type' ? start.id : 'login';
  const notes = type === 'note';
  const [group, setGroup] = useState(start.kind === 'group' ? start.id : '');
  const [q, setQ] = useState('');
  const menu = useEntryMenu();

  const rows = useMemo(() => entries
    .filter((e) => (favs ? e.favorite : typeOf(e) === type))
    .filter((e) => !group || e.group === group), [entries, favs, type, group]);
  const shown = rows.filter((e) => matches(e, q.trim().toLowerCase()));
  const used = GROUPS.filter((g) => entries.some((e) => e.group === g.id && typeOf(e) === type));
  const t = TYPES[type];
  const title = favs ? 'Favourites' : t.plural;

  return (
    <Page eyebrow={`${rows.length} saved`} title={title}
      left={back ? <IconBtn ring icon="chevron-back" label="Back" onPress={back} /> : null}
      right={favs ? null : <IconBtn ring icon="add" label={`Add ${t.label.toLowerCase()}`} onPress={() => go('entry', { edit: true, type, group })} />}>
      <SearchBox value={q} onChangeText={setQ} placeholder={`Search ${title.toLowerCase()}`} autoFocus={!!params.search} />

      {!notes && !favs && used.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} role="radiogroup" aria-label="Group">
          <Chip label="All" on={!group} onPress={() => setGroup('')} />
          {used.map((g) => <Chip key={g.id} label={g.name} on={group === g.id} onPress={() => setGroup(g.id)} />)}
        </ScrollView>
      ) : null}

      {!rows.length ? <T muted style={{ textAlign: 'center', paddingVertical: 24 }}>{favs ? 'Nothing here yet. Use ··· on any item to add it to Favourites.' : EMPTY[type]}</T> : null}
      {rows.length && !shown.length ? <T muted>Nothing matches "{q}".</T> : null}

      {shown.length ? (
        <Panel>
          {shown.map((e) => (
            <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 22, backgroundColor: c.ink2 }}>
              <Pressable onPress={() => go('entry', { id: e.id })} accessibilityRole="button" accessibilityLabel={`${e.title}${subtitle(e) ? ', ' + subtitle(e) : ''}`}
                style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, minHeight: 64, opacity: pressed ? 0.6 : 1 })}>
                <SiteTile entry={e} dark size={42} />
                <View style={{ flex: 1 }}>
                  <T color={e.broken ? '#ff8a80' : '#fff'} weight="600" numberOfLines={1}>{e.title}{e.favorite ? '  ★' : ''}</T>
                  {/* Notes hold secrets, so the list shows when one changed, not its first line. */}
                  <T size={12} color={c.inkMuted} numberOfLines={1}>{typeOf(e) === 'note' ? `Changed ${ago(e.updatedAt).toLowerCase()}` : subtitle(e)}</T>
                </View>
              </Pressable>
              {e.broken ? null : <IconBtn dark icon="ellipsis-horizontal" label={`More for ${e.title}`} onPress={() => menu.open(e)} color={c.inkMuted} />}
            </View>
          ))}
        </Panel>
      ) : null}
    </Page>
  );
}
