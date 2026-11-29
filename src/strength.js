// How hard a password is to guess, and what's wrong across the vault. Pure, runs anywhere.
import { PIN_FIELDS } from './types.js';

const COMMON = new Set(['password', 'password1', 'password123', '123456', '12345678', '123456789', '1234567890', 'qwerty', 'qwerty123',
  'abc123', '111111', '123123', 'iloveyou', 'admin', 'welcome', 'letmein', 'monkey', 'dragon', 'football', 'baseball',
  'sunshine', 'princess', 'master', 'shadow', 'superman', 'trustno1', 'passw0rd', 'p@ssw0rd', 'india123', 'asdfgh', 'zxcvbn']);

// Rough bits of entropy, cut down for patterns people use. Not zxcvbn, but catches the usual mistakes.
export function strength(pw = '') {
  if (!pw) return { bits: 0, label: 'None', level: 0 };
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/[0-9]/.test(pw)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) pool += 33;
  let bits = pw.length * Math.log2(pool);

  const lower = pw.toLowerCase();
  if (COMMON.has(lower) || COMMON.has(lower.replace(/[0-9!@#$]+$/, ''))) bits = Math.min(bits, 10);
  if (/^(.)\1+$/.test(pw)) bits = Math.min(bits, 8);
  if (/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(pw)) bits *= 0.6;
  if (/^[A-Za-z]+[0-9!@#$.]{0,6}$/.test(pw) && pw.length < 14) bits *= 0.5; // "Name2024!" style
  if (/(.)\1\1/.test(pw)) bits *= 0.85;

  const level = bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return { bits: Math.round(bits), level, label: ['None', 'Weak', 'Fair', 'Strong', 'Very strong'][level] };
}

// PINs a thief tries first: repeats, runs, keypad patterns, years.
const EASY_PINS = new Set(['1234', '0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1212', '1122', '2580', '0852',
  '4321', '6969', '1004', '2000', '7777', '123456', '000000', '111111', '121212', '654321', '123123', '112233', '666666', '696969', '159753']);
export const easyPin = (p) => EASY_PINS.has(p) || /^(19|20)\d\d$/.test(p) || /^(\d)\1+$/.test(p);

// Entries that need attention: weak or reused passwords, easy or reused bank/card PINs.
export function securityIssues(entries) {
  const live = entries.filter((e) => e.type !== 'note' && !e.broken);
  const pwUses = new Map(), pinUses = new Map();
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const e of live) {
    if (e.password) bump(pwUses, e.password);
    for (const p of new Set(PIN_FIELDS.map((k) => e[k]).filter(Boolean))) bump(pinUses, p); // same PIN twice in one bank counts once
  }
  const out = [];
  for (const e of live) {
    const reasons = [];
    if (e.password && strength(e.password).level <= 1) reasons.push('Weak password');
    if (e.password && pwUses.get(e.password) > 1) reasons.push(`Password used on ${pwUses.get(e.password)} sites`);
    const pins = PIN_FIELDS.filter((k) => e[k]);
    if (pins.some((k) => easyPin(e[k]))) reasons.push('Easy-to-guess PIN');
    if (pins.some((k) => pinUses.get(e[k]) > 1)) reasons.push('Same PIN as another bank or card');
    if (reasons.length) out.push({ entry: e, reasons });
  }
  return out;
}
