// Locks the vault after a while without use, or when you leave the app.
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { lock, getVault } from './vault';
import { usePref } from './prefs';

export const OPTIONS = [
  { ms: 0, label: 'As soon as I leave the app' },
  { ms: 60_000, label: 'After 1 minute' },
  { ms: 5 * 60_000, label: 'After 5 minutes' },
  { ms: 15 * 60_000, label: 'After 15 minutes' },
];
// File pickers and share sheets put the app in the background; don't lock under them.
let paused = 0;
export async function withoutAutoLock(fn) {
  paused++;
  try { return await fn(); } finally { setTimeout(() => { paused--; }, 1500); }
}

export const useAutoLockSetting = () => usePref('autolock', 5 * 60_000);

// Returns a function to call on every touch/key press (marks the app as in use).
export function useAutoLock() {
  const lastUse = useRef(Date.now());
  const awayAt = useRef(0);
  const [ms] = useAutoLockSetting();

  useEffect(() => {
    const idle = setInterval(() => {
      if (getVault().phase === 'unlocked' && !paused && Date.now() - lastUse.current > Math.max(ms, 60_000)) lock();
    }, 10_000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') { awayAt.current = Date.now(); if (ms === 0 && !paused) lock(); }
      if (st === 'active' && awayAt.current && !paused && Date.now() - awayAt.current > ms) lock();
      if (st === 'active') lastUse.current = Date.now();
    });
    const onKey = () => { lastUse.current = Date.now(); };
    if (Platform.OS === 'web') window.addEventListener('keydown', onKey);
    return () => { clearInterval(idle); sub.remove(); if (Platform.OS === 'web') window.removeEventListener('keydown', onKey); };
  }, [ms]);

  return () => { lastUse.current = Date.now(); };
}
