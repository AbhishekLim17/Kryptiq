import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomBar, DialogProvider, Page, T, Toast, useC, useTheme } from './src/ui';
import { init, useVault } from './src/vault';
import { useAutoLock } from './src/autolock';
import { blockScreenshots } from './src/device';
import Welcome from './src/screens/Welcome';
import Unlock from './src/screens/Unlock';
import Home from './src/screens/Home';
import List from './src/screens/List';
import Entry from './src/screens/Entry';
import Generator from './src/screens/Generator';
import Settings from './src/screens/Settings';
import Security from './src/screens/Security';
import Tools from './src/screens/Tools';

init();
blockScreenshots();

// Left, centre (raised circle), right.
const TABS = [
  { id: 'security', label: 'Security', icon: 'pulse-outline', root: 'security' },
  { id: 'home', label: 'Home', icon: 'home-outline', root: 'home' },
  { id: 'menu', label: 'Tools', icon: 'grid-outline', root: 'tools' },
];
const SCREENS = { home: Home, list: List, entry: Entry, generator: Generator, settings: Settings, security: Security, tools: Tools };
const fresh = () => Object.fromEntries(TABS.map((t) => [t.id, [{ name: t.root, params: {} }]]));

// One stack of screens per tab; switching tabs keeps each tab where it was.
function Vault() {
  const [tab, setTab] = useState('home');
  const [stacks, setStacks] = useState(fresh);
  const stack = stacks[tab];
  const top = stack[stack.length - 1];

  const go = (name, params = {}, toTab = tab) => {
    const root = TABS.find((t) => t.id === toTab).root;
    setStacks((s) => ({ ...s, [toTab]: name === root ? [{ name, params }] : [...s[toTab], { name, params }] }));
    setTab(toTab);
  };
  const back = stack.length > 1 ? () => setStacks((s) => ({ ...s, [tab]: s[tab].slice(0, -1) })) : null;
  const pickTab = (id) => (id === tab ? setStacks((s) => ({ ...s, [id]: [s[id][0]] })) : setTab(id)); // tapping the open tab goes back to its start

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (back) { back(); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [back, tab]);

  const Screen = SCREENS[top.name];
  return (
    <View style={{ flex: 1 }}>
      <Screen key={`${tab}:${stack.length}:${top.name}:${top.params.id || ''}`} go={go} back={back} params={top.params} />
      <BottomBar tabs={TABS} active={tab} onChange={pickTab} />
    </View>
  );
}

function Screens() {
  const c = useC();
  const { phase } = useVault();
  const touched = useAutoLock();

  if (phase === 'loading') return <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.fg} accessibilityLabel="Loading" /></View>;
  if (phase === 'noConfig') return <Page title="Kryptiq"><T>This build has no Firebase project set up yet.</T></Page>;
  if (phase === 'signedOut') return <Welcome />;
  if (phase === 'locked') return <Unlock />;
  return <View style={{ flex: 1 }} onTouchStart={touched}><Vault /></View>; // a fresh Vault (tabs reset) after every unlock
}

export default function App() {
  const { dark } = useTheme(); // re-renders everything below when the theme changes
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: dark ? '#0e0e10' : '#efefef' }}>
        <DialogProvider>
          <Screens />
          <Toast />
          <StatusBar style={dark ? 'light' : 'dark'} />
        </DialogProvider>
      </View>
    </SafeAreaProvider>
  );
}
