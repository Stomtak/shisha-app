import {
  BellRing,
  Check,
  Cloud,
  FlaskConical,
  LayoutGrid,
  Leaf,
  Settings,
  Square,
  Timer,
} from 'lucide-react';
import {
  formatSeconds,
  getCurrentStep,
  getNextStep,
  useTimers,
} from '../store/useTimerStore';

export type NavTab = 'all' | 'tobaccos' | 'mixes' | 'timers' | 'sync' | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'tobaccos', label: 'Tobaccos', icon: Leaf },
  { id: 'mixes', label: 'Mixes', icon: FlaskConical },
  { id: 'timers', label: 'Timers', icon: Timer },
  { id: 'sync', label: 'Sync & Share', icon: Cloud },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({
  activeTab,
  onTabChange,
  children,
}: {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: React.ReactNode;
}) {
  const { timers, ringingTimers, acknowledgeTimer, skipToNextStep, dismissTimer } = useTimers();
  const runningCount = timers.filter((t) => t.status === 'running').length;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-800/80 bg-zinc-950 p-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <img src="./icon.svg" alt="" className="h-8 w-8 rounded-lg" />
          <div>
            <div className="text-sm font-bold tracking-tight text-zinc-100">Shisha Diary</div>
            <div className="text-[10px] text-zinc-500">Local-first · Zero backend</div>
          </div>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-zinc-900 text-rose-400'
                    : 'text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.id === 'timers' && (runningCount > 0 || ringingTimers.length > 0) && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      ringingTimers.length > 0
                        ? 'animate-pulse bg-rose-500 text-white'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {ringingTimers.length > 0 ? '!' : runningCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Mini active timer widget in sidebar */}
        {timers.length > 0 && (
          <div className="mt-auto rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Next Timer
            </div>
            <div className="mt-1 truncate text-xs font-medium text-zinc-200">{timers[0].name}</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-amber-400">
              {formatSeconds(timers[0].remainingSeconds)}
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex min-h-screen flex-1 flex-col pb-20 md:pb-0">
        {/* Global Ringing Alarm Banner */}
        {ringingTimers.length > 0 && (
          <div className="sticky top-0 z-40 border-b border-rose-500/60 bg-rose-950/95 px-4 py-3 backdrop-blur">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
              {ringingTimers.map((rt) => {
                const step = getCurrentStep(rt);
                const nextStep = getNextStep(rt);
                return (
                  <div key={rt.id} className="flex flex-1 flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BellRing className="h-5 w-5 animate-bounce text-rose-400" />
                      <div>
                        <div className="text-sm font-bold text-white">{step.label}</div>
                        <div className="text-xs text-rose-200">
                          {rt.steps.length > 1
                            ? `Step ${rt.stepIndex + 1}/${rt.steps.length} · `
                            : ''}
                          Round {rt.round} finished!
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => acknowledgeTimer(rt.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-4 w-4" />
                        {step.loop
                          ? `Done -> Round ${rt.round + 1}`
                          : nextStep
                            ? `Done -> ${nextStep.label} (${formatSeconds(nextStep.durationSeconds)})`
                            : 'Done'}
                      </button>
                      {step.loop && nextStep && (
                        <button
                          type="button"
                          onClick={() => skipToNextStep(rt.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                        >
                          Next: {nextStep.label}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => dismissTimer(rt.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 px-3 py-2 text-xs font-medium text-rose-100 hover:bg-rose-900"
                      >
                        <Square className="h-3.5 w-3.5" /> Stop
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-zinc-800 bg-zinc-950/95 px-1 py-1.5 backdrop-blur md:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1 text-[10px] font-medium ${
                active ? 'text-rose-400' : 'text-zinc-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label.split(' ')[0]}</span>
              {item.id === 'timers' && (runningCount > 0 || ringingTimers.length > 0) && (
                <span
                  className={`absolute right-2 top-0.5 h-2 w-2 rounded-full ${
                    ringingTimers.length > 0 ? 'animate-ping bg-rose-500' : 'bg-amber-400'
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
