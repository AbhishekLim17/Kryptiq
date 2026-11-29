// Random passwords from the system's secure random source.
const SETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz', // no l: looks like 1/I when typed off a screen
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', // no I, O
  digits: '23456789', // no 0, 1
  symbols: '!@#$%^&*-_=+?',
};

// Unbiased index in [0, n): throw away bytes that would favour low numbers.
function randomIndex(n) {
  const limit = 256 - (256 % n);
  const b = new Uint8Array(1);
  do globalThis.crypto.getRandomValues(b); while (b[0] >= limit);
  return b[0] % n;
}

export function generatePassword({ length = 20, digits = true, symbols = true } = {}) {
  const sets = [SETS.lower, SETS.upper, ...(digits ? [SETS.digits] : []), ...(symbols ? [SETS.symbols] : [])];
  const all = sets.join('');
  const len = Math.max(sets.length, Math.min(64, length));
  for (;;) {
    let pw = '';
    for (let i = 0; i < len; i++) pw += all[randomIndex(all.length)];
    if (sets.every((s) => [...pw].some((ch) => s.includes(ch)))) return pw; // every chosen kind appears
  }
}

// Rough strength for the master password: length matters most.
export function masterPasswordProblem(pw) {
  if (pw.length < 12) return 'Use at least 12 characters. Four random words work well, like "river-candle-orbit-mango".';
  if (/^(.)\1+$/.test(pw) || /^(0123|1234|abcd|qwer|pass)/i.test(pw)) return 'That is too easy to guess.';
  return '';
}
