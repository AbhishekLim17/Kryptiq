// Groups (like folders) and how sites are shown. Pure.

export const GROUPS = [
  { id: 'personal', name: 'Personal', color: '#2fb37a' },
  { id: 'work', name: 'Work', color: '#e0a526' },
  { id: 'finance', name: 'Finance', color: '#3b82f6' },
  { id: 'shopping', name: 'Shopping', color: '#ec6a2c' },
  { id: 'social', name: 'Social', color: '#d946a8' },
  { id: 'gaming', name: 'Gaming', color: '#8b5cf6' },
];
export const groupById = (id) => GROUPS.find((g) => g.id === id);

export function domainOf(url = '') {
  const u = url.trim();
  if (!u) return '';
  try { return new URL(/^[a-z]+:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

// Same site, same colour, every time.
const TILE_COLORS = ['#e5484d', '#f76b15', '#ffb224', '#30a46c', '#12a594', '#0090ff', '#3e63dd', '#8e4ec6', '#d6409f', '#6e56cf', '#00a2c7', '#46a758'];
export function tileColor(key = '') {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TILE_COLORS[h % TILE_COLORS.length];
}
