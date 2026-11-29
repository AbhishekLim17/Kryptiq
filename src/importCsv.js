// Reads password files exported from Chrome, Edge, Firefox or Bitwarden.

// RFC 4180 CSV: quoted fields, "" inside quotes, commas and line breaks inside quotes.
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f !== ''));
}

const COLUMNS = {
  title: ['name', 'title'],
  url: ['url', 'login_uri', 'website'],
  username: ['username', 'login_username', 'email', 'login'],
  password: ['password', 'login_password'],
  notes: ['note', 'notes', 'extra'],
};

const hostOf = (url) => {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
};

// Returns {entries, skipped}. Throws if the file isn't a password export at all.
export function readPasswordCsv(text) {
  const [header, ...rows] = parseCsv(text);
  const names = (header || []).map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(Object.entries(COLUMNS).map(([k, opts]) => [k, names.findIndex((n) => opts.includes(n))]));
  if (col.password < 0) throw new Error('This file has no "password" column. Export your passwords from Chrome as a CSV file and try again.');

  const entries = [];
  let skipped = 0;
  for (const r of rows) {
    const get = (k) => (col[k] >= 0 ? (r[col[k]] ?? '').trim() : '');
    const e = { title: get('title'), url: get('url'), username: get('username'), password: r[col.password] ?? '', notes: get('notes') };
    if (!e.password) { skipped++; continue; }
    if (!e.title) e.title = hostOf(e.url) || e.username || 'Untitled';
    entries.push(e);
  }
  return { entries, skipped };
}
