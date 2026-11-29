// Small per-device preferences (not secret), shared live across screens.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const values = {};
const subs = new Map(); // key -> Set of setters

export function getPref(key, fallback) { return key in values ? values[key] : fallback; }

export function usePref(key, fallback) {
  const [v, setV] = useState(getPref(key, fallback));
  useEffect(() => {
    if (!subs.has(key)) subs.set(key, new Set());
    subs.get(key).add(setV);
    if (!(key in values)) {
      AsyncStorage.getItem('kryptiq:' + key).then((s) => {
        if (s == null) return;
        values[key] = JSON.parse(s);
        subs.get(key).forEach((f) => f(values[key]));
      }).catch(() => {});
    }
    return () => subs.get(key).delete(setV);
  }, [key]);
  const change = (next) => {
    values[key] = next;
    subs.get(key)?.forEach((f) => f(next));
    AsyncStorage.setItem('kryptiq:' + key, JSON.stringify(next)).catch(() => {});
  };
  return [v, change];
}
