// Kinds of things the vault holds, and their fields. Forms, detail screens and lists are built from this.
// Every field is stored inside the encrypted entry; nothing here reaches the server in plain text.

const NOTES = { k: 'notes', label: 'Notes', kind: 'multiline' };

export const TYPES = {
  login: {
    label: 'Password', plural: 'Passwords', icon: 'key-outline', tone: 'mint', titleLabel: 'Name', titlePlaceholder: 'GitHub',
    fields: [
      { k: 'url', label: 'Website', kind: 'url', placeholder: 'https://github.com' },
      { k: 'username', label: 'Email or username', copy: true },
      { k: 'password', label: 'Password', secret: true, copy: true, gen: true },
      NOTES,
    ],
  },
  bank: {
    label: 'Bank account', plural: 'Banks', icon: 'business-outline', tone: 'peach', titleLabel: 'Bank name', titlePlaceholder: 'HDFC Bank',
    fields: [
      { k: 'holder', label: 'Account holder' },
      { k: 'account', label: 'Account number', kind: 'digits', copy: true, mask: true },
      { k: 'ifsc', label: 'IFSC code', kind: 'caps', copy: true, placeholder: 'HDFC0001234' },
      { k: 'username', label: 'Customer ID / User ID', copy: true },
      { k: 'password', label: 'Net banking password', secret: true, copy: true, gen: true },
      { k: 'txnPassword', label: 'Transaction password', secret: true, copy: true },
      { k: 'mpin', label: 'MPIN (mobile banking)', kind: 'pin', secret: true, copy: true },
      { k: 'upiPin', label: 'UPI PIN', kind: 'pin', secret: true, copy: true },
      { k: 'atmPin', label: 'ATM / debit card PIN', kind: 'pin', secret: true, copy: true },
      { k: 'tpin', label: 'Phone banking TPIN', kind: 'pin', secret: true, copy: true },
      { k: 'mobile', label: 'Registered mobile', kind: 'phone' },
      { k: 'url', label: 'Net banking website', kind: 'url', placeholder: 'https://netbanking.hdfcbank.com' },
      NOTES,
    ],
  },
  card: {
    label: 'Card', plural: 'Cards', icon: 'card-outline', tone: 'lavender', titleLabel: 'Card name', titlePlaceholder: 'HDFC Millennia credit card',
    fields: [
      { k: 'holder', label: 'Name on card', kind: 'caps' },
      { k: 'number', label: 'Card number', kind: 'card', secret: true, copy: true },
      { k: 'expiry', label: 'Expiry (MM/YY)', kind: 'expiry', placeholder: '08/29' },
      { k: 'cvv', label: 'CVV', kind: 'pin', max: 4, secret: true, copy: true },
      { k: 'pin', label: 'Card PIN', kind: 'pin', secret: true, copy: true },
      NOTES,
    ],
  },
  passkey: {
    label: 'Passkey', plural: 'Passkeys', icon: 'finger-print-outline', tone: 'mint', titleLabel: 'Website or app', titlePlaceholder: 'Google',
    fields: [
      { k: 'url', label: 'Website', kind: 'url', placeholder: 'https://accounts.google.com' },
      { k: 'username', label: 'Account (email or username)', copy: true },
      { k: 'storedIn', label: 'Where the passkey is saved', kind: 'choice', options: ['Google Password Manager', 'iCloud Keychain', 'Windows Hello', 'Security key', 'Samsung Pass', 'Other'] },
      { k: 'device', label: 'Device', placeholder: 'Pixel 8, work laptop, YubiKey…' },
      { k: 'recovery', label: 'Recovery / backup codes', kind: 'multiline', secret: true, copy: true },
      NOTES,
    ],
  },
  note: {
    label: 'Secure note', plural: 'Secure notes', icon: 'document-text-outline', tone: 'lavender', titleLabel: 'Title', titlePlaceholder: 'Home Wi-Fi',
    fields: [{ k: 'notes', label: 'Note', kind: 'multiline', placeholder: 'Recovery codes, licence keys, Wi-Fi passwords…' }],
  },
};
export const TYPE_ORDER = ['login', 'bank', 'card', 'passkey', 'note'];
export const typeOf = (e) => (TYPES[e?.type] ? e.type : 'login');
export const FIELD_KEYS = [...new Set(Object.values(TYPES).flatMap((t) => t.fields.map((f) => f.k)))];
// PINs that unlock money; checked for easy guesses and reuse (CVV is printed on the card, so it isn't).
export const PIN_FIELDS = ['mpin', 'upiPin', 'atmPin', 'tpin', 'pin'];

// ---- input clean-up while typing ----
export function tidy(kind, v, max) {
  if (kind === 'pin') return v.replace(/\D/g, '').slice(0, max || 6);
  if (kind === 'digits') return v.replace(/\D/g, '').slice(0, 20);
  if (kind === 'phone') return v.replace(/[^\d+ ]/g, '').slice(0, 16);
  if (kind === 'caps') return v.toUpperCase();
  if (kind === 'card') return v.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
  if (kind === 'expiry') {
    const d = v.replace(/\D/g, '').slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  }
  return v;
}

// Luhn check: every real card number passes it, typos usually don't.
export function luhnOk(number) {
  const d = number.replace(/\D/g, '');
  if (d.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

export function cardNetwork(number = '') {
  const d = number.replace(/\D/g, '');
  if (/^4/.test(d)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^3[47]/.test(d)) return 'Amex';
  if (/^(60|65|81|82|508|353|356)/.test(d)) return 'RuPay';
  if (/^(36|38|30[0-5])/.test(d)) return 'Diners';
  return '';
}

export const last4 = (v = '') => v.replace(/\D/g, '').slice(-4);

// Problems with what was typed, keyed by field (shown under the field).
export function fieldErrors(type, e) {
  const err = {};
  for (const f of TYPES[type].fields) {
    const v = (e[f.k] || '').trim();
    if (!v) continue;
    if (f.kind === 'pin' && (v.length < (f.k === 'cvv' ? 3 : 4))) err[f.k] = f.k === 'cvv' ? 'A CVV has 3 or 4 digits.' : 'A PIN has 4 to 6 digits.';
    if (f.kind === 'card' && !luhnOk(v)) err[f.k] = 'That doesn\'t look like a card number. Check for a typo.';
    if (f.kind === 'expiry' && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(v)) err[f.k] = 'Use MM/YY, like 08/29.';
    if (f.kind === 'caps' && f.k === 'ifsc' && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v)) err[f.k] = 'An IFSC code is 11 characters, like HDFC0001234.';
  }
  return err;
}

// One line under the name in lists.
export function subtitle(e) {
  const t = typeOf(e);
  if (t === 'bank') return [e.account && `A/c •••• ${last4(e.account)}`, e.username && `ID ${e.username}`].filter(Boolean).join(' · ');
  if (t === 'card') return [cardNetwork(e.number), e.number && `•••• ${last4(e.number)}`, e.expiry].filter(Boolean).join(' · ');
  if (t === 'passkey') return [e.storedIn, e.username].filter(Boolean).join(' · ');
  if (t === 'note') return '';
  return e.username || '';
}
