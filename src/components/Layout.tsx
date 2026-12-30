import {
  BarChart3,
  BellRing,
  Check,
  Cloud,
  Flame,
  FlaskConical,
  Hourglass,
  LayoutGrid,
  Leaf,
  Settings,
  Square,
  Timer,
  Undo2,
} from 'lucide-react';
import {
  doneLabel,
  formatSeconds,
  hasFollowUp,
  timerOrder,
  useTimerClock,
  useTimers,
} from '../store/useTimerStore';

import type { NavTab } from '../lib/features';
import { AppFooter } from './AppFooter';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'tobaccos', label: 'Tobaccos', icon: Leaf },
  { id: 'mixes', label: 'Mixes', icon: FlaskConical },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'sessions', label: 'Sessions', icon: Flame },
  { id: 'timers', label: 'Timers', icon: Timer },
  { id: 'sync', label: 'Sync & Share', icon: Cloud },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({
  tabs,
  activeTab,
  onTabChange,
  children,
}: {
  tabs: NavTab[];
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: React.ReactNode;
}) {
  const items = NAV_ITEMS.filter((item) => tabs.includes(item.id));
  const {
    timers,
    ringingTimers,
    inProgressTimers,
    markInProgress,
    acknowledgeTimer,
    revertTimer,
    dismissTimer,
  } = useTimers();
  const now = useTimerClock(inProgressTimers.length > 0);
  const currentTimer = [...timers].sort((a, b) => timerOrder(a) - timerOrder(b)).at(0);
  const activeCount = timers.filter((t) => t.status === 'running' || t.status === 'in_progress').length;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 md:flex">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-zinc-800/80 bg-zinc-950 p-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <img src="./icon.svg" alt="" className="h-8 w-8 rounded-lg" />
          <div>
            <div className="text-sm font-bold tracking-tight text-zinc-100">Shisha Diary</div>
            <div className="text-[10px] text-zinc-500">Local-first · Zero backend</div>
          </div>
        </div>

        <nav className="space-y-1">
          {items.map((item) => {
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
                {item.id === 'timers' && (activeCount > 0 || ringingTimers.length > 0) && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      ringingTimers.length > 0
                        ? 'animate-pulse bg-rose-500 text-white'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {ringingTimers.length > 0 ? '!' : activeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3 pt-6">
        {/* Mini active timer widget in sidebar */}
        {currentTimer && (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Current Timer
            </div>
            <div className="mt-1 truncate text-xs font-medium text-zinc-200">
              {currentTimer.step.label}
            </div>
            <div
              className={`mt-0.5 ${
                currentTimer.status === 'in_progress'
                  ? 'text-sm font-semibold text-amber-400'
                  : currentTimer.status === 'ringing'
                    ? 'font-mono text-lg font-bold text-rose-400'
                    : 'font-mono text-lg font-bold text-amber-400'
              }`}
            >
              {currentTimer.status === 'in_progress'
                ? 'In progress'
                : formatSeconds(currentTimer.remainingSeconds)}
            </div>
          </div>
        )}
        <AppFooter />
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-h-screen flex-1 flex-col pb-20 md:pb-0">
        {/* Global Ringing & In-Progress Timer Banners */}
        {(ringingTimers.length > 0 || inProgressTimers.length > 0) && (
          // Above open dialogs (z-50): alarms and between-steps must always be within reach
          <div className="sticky top-0 z-[60] max-h-[60vh] overflow-y-auto">
            {ringingTimers.length > 0 && (
              <div className="border-b border-rose-500/60 bg-rose-950/95 px-4 py-3 backdrop-blur">
                <ul className="mx-auto max-w-5xl space-y-3">
                  {ringingTimers.map((rt) => {
                    const follows = hasFollowUp(rt);
                    return (
                      <li
                        key={rt.id}
                        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <BellRing className="h-5 w-5 shrink-0 animate-bounce text-rose-400" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold break-words text-white">
                              {rt.step.label}
                            </div>
                            <div className="text-xs text-rose-200">Round {rt.round} finished!</div>
                          </div>
                        </div>
                        <div className="flex items-stretch gap-2">
                          {follows ? (
                            <button
                              type="button"
                              onClick={() => markInProgress(rt.id)}
                              className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                            >
                              <Hourglass className="h-4 w-4 shrink-0" />
                              <span className="min-w-0 break-words">In progress</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => acknowledgeTimer(rt.id)}
                              className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                            >
                              <Check className="h-4 w-4 shrink-0" />
                              <span className="min-w-0 break-words">{doneLabel(rt)}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => dismissTimer(rt.id)}
                            aria-label={`Stop ${rt.step.label}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-400/40 px-3 py-2 text-xs font-medium text-rose-100 hover:bg-rose-900"
                          >
                            <Square className="h-3.5 w-3.5" /> Stop
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {inProgressTimers.length > 0 && (
              <div className="border-b border-amber-500/50 bg-amber-950/95 px-4 py-2.5 backdrop-blur">
                <ul className="mx-auto max-w-5xl space-y-2.5">
                  {inProgressTimers.map((t) => (
                    <li
                      key={t.id}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Hourglass className="h-4 w-4 shrink-0 text-amber-400" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold break-words text-white">
                            {t.step.label}
                          </div>
                          <div className="text-xs text-amber-200">
                            In progress
                            {t.inProgressSince !== undefined &&
                              ` · ${formatSeconds(Math.max(0, Math.floor((now - t.inProgressSince) / 1000)))}`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-stretch gap-2">
                        {t.undo && (
                          <button
                            type="button"
                            onClick={() => revertTimer(t.id)}
                            aria-label={`Back to ${t.undo.before[0].step.label}`}
                            title={`Back to ${t.undo.before[0].step.label}`}
                            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-400/30 px-2.5 py-2 text-amber-100 hover:bg-amber-900"
                          >
                            <Undo2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => acknowledgeTimer(t.id)}
                          className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 break-words">{doneLabel(t)}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissTimer(t.id)}
                          aria-label={`Stop ${t.step.label}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-amber-400/30 px-3 py-2 text-xs font-medium text-amber-100 hover:bg-amber-900"
                        >
                          <Square className="h-3.5 w-3.5" /> Stop
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-zinc-800 bg-zinc-950/95 px-1 py-1.5 backdrop-blur md:hidden">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg py-1 text-[10px] font-medium ${
                active ? 'text-rose-400' : 'text-zinc-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-full truncate">{item.label.split(' ')[0]}</span>
              {item.id === 'timers' && (activeCount > 0 || ringingTimers.length > 0) && (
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
