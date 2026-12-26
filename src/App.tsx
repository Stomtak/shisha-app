import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { CatalogView } from './components/CatalogView';
import { Layout, type NavTab } from './components/Layout';
import { MixesView } from './components/MixesView';
import { RatingsView } from './components/RatingsView';
import { SettingsView } from './components/SettingsView';
import { SyncExportView } from './components/SyncExportView';
import { TimersView } from './components/TimersView';
import { TobaccosView } from './components/TobaccosView';
import { alarmEngine } from './lib/alarm';
import { ShishaContext, useShishaStoreState } from './store/useShishaStore';
import { TimerProvider } from './store/useTimerStore';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    alarmEngine.stopRinging();
    return { error };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    alarmEngine.stopRinging();
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-zinc-950 p-6 text-center text-zinc-200">
          <h1 className="text-lg font-bold text-rose-400">Something went wrong</h1>
          <p className="max-w-md text-xs text-zinc-400">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => {
              alarmEngine.stopRinging();
              window.location.reload();
            }}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Stop Alarm &amp; Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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
    <AppErrorBoundary>
      <ShishaContext.Provider value={store}>
        <TimerProvider>
          <Layout activeTab={tab} onTabChange={setTab}>
            {tab === 'all' && <CatalogView />}
            {tab === 'tobaccos' && <TobaccosView />}
            {tab === 'mixes' && <MixesView />}
            {tab === 'ratings' && <RatingsView />}
            {tab === 'timers' && <TimersView />}
            {tab === 'sync' && <SyncExportView />}
            {tab === 'settings' && <SettingsView />}
          </Layout>
        </TimerProvider>
      </ShishaContext.Provider>
    </AppErrorBoundary>
  );
}

export default App;
