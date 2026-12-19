import { useState } from 'react';
import { CatalogView } from './components/CatalogView';
import { Layout, type NavTab } from './components/Layout';
import { MixesView } from './components/MixesView';
import { SettingsView } from './components/SettingsView';
import { SyncExportView } from './components/SyncExportView';
import { TimersView } from './components/TimersView';
import { TobaccosView } from './components/TobaccosView';
import { ShishaContext, useShishaStoreState } from './store/useShishaStore';
import { TimerProvider } from './store/useTimerStore';

export function App() {
  const store = useShishaStoreState();
  const [tab, setTab] = useState<NavTab>('all');

  if (!store.loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading Shisha Diary...
      </div>
    );
  }

  return (
    <ShishaContext.Provider value={store}>
      <TimerProvider>
        <Layout activeTab={tab} onTabChange={setTab}>
          {tab === 'all' && <CatalogView />}
          {tab === 'tobaccos' && <TobaccosView />}
          {tab === 'mixes' && <MixesView />}
          {tab === 'timers' && <TimersView />}
          {tab === 'sync' && <SyncExportView />}
          {tab === 'settings' && <SettingsView />}
        </Layout>
      </TimerProvider>
    </ShishaContext.Provider>
  );
}

export default App;
