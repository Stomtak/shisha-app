import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { CatalogView } from './components/CatalogView';
import { Layout } from './components/Layout';
import { MixesView } from './components/MixesView';
import { QuickRateModal } from './components/QuickRateModal';
import { SessionModal } from './components/SessionModal';
import { SessionsView } from './components/SessionsView';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { SharedSessionModal } from './components/SharedSessionModal';
import { SharedTimerModal } from './components/SharedTimerModal';
import { SyncExportView } from './components/SyncExportView';
import { TimersView } from './components/TimersView';
import { TobaccosView } from './components/TobaccosView';
import { UndoToast } from './components/UndoToast';
import { UnratedReminder } from './components/UnratedReminder';
import { alarmEngine } from './lib/alarm';
import { featuresOf, visibleTabs, type NavTab } from './lib/features';
import { closeSessionForm, useSessionForm } from './lib/sessionForm';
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
  const [chosenTab, setTab] = useState<NavTab>('all');
  const [quickRating, setQuickRating] = useState(false);
  const sessionStart = useSessionForm();
  const tabs = visibleTabs(featuresOf(store.data.settings));
  const tab = tabs.includes(chosenTab) ? chosenTab : tabs[0];

  // The routine lives on the first tab, which handles the shortcut itself once it is shown
  useEffect(() => {
    const check = () => {
      if (window.location.hash === '#prepare') setTab('all');
    };
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);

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
          <Layout tabs={tabs} activeTab={tab} onTabChange={setTab}>
            {tab !== 'stats' && <UnratedReminder onRate={() => setQuickRating(true)} />}
            {tab === 'all' && <CatalogView />}
            {tab === 'tobaccos' && <TobaccosView home={tabs[0] === 'tobaccos'} />}
            {tab === 'mixes' && <MixesView />}
            {tab === 'stats' && <StatsView />}
            {tab === 'sessions' && <SessionsView />}
            {tab === 'timers' && <TimersView />}
            {tab === 'sync' && <SyncExportView />}
            {tab === 'settings' && <SettingsView />}
          </Layout>
          {quickRating && <QuickRateModal onClose={() => setQuickRating(false)} />}
          {sessionStart && <SessionModal {...sessionStart} onClose={closeSessionForm} />}
          <SharedTimerModal />
          <SharedSessionModal />
          <UndoToast />
        </TimerProvider>
      </ShishaContext.Provider>
    </AppErrorBoundary>
  );
}

export default App;
