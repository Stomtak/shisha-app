import { Bot, Check, Copy, RotateCcw, Sliders } from 'lucide-react';
import { useState } from 'react';
import { alarmEngine } from '../lib/alarm';
import { useShishaStore } from '../store/useShishaStore';
import type { AlarmTone, StashMode } from '../types/shisha';

const MCP_SNIPPET = `{
  "mcpServers": {
    "shisha-diary": {
      "command": "node",
      "args": ["/path/to/shisha-app/mcp/server.mjs"],
      "env": {
        "SHISHA_DATA_FILE": "/path/to/shisha-diary.json"
      }
    }
  }
}`;

export function SettingsView() {
  const { data, updateSettings, resetData } = useShishaStore();
  const [copiedMcp, setCopiedMcp] = useState(false);

  const settings = data.settings;

  const setStashMode = (mode: StashMode) => {
    updateSettings({ stashMode: mode });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-100">Settings</h1>
        <p className="text-xs text-zinc-400">
          Customize stash tracking, alarm audio, profile, and MCP AI agent integration
        </p>
      </div>

      {/* Stash Tracking Mode */}
      <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-semibold text-zinc-100">Stash Tracking Mode</h2>
        </div>
        <p className="text-xs text-zinc-400">
          Choose whether to track tobaccos with a simple checkmark (have it / don&apos;t have it) or
          exact grams remaining.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setStashMode('checkmark')}
            className={`rounded-xl border p-4 text-left transition ${
              settings.stashMode === 'checkmark'
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
            }`}
          >
            <div className="text-sm font-semibold text-zinc-100">Checkmark Mode</div>
            <div className="mt-1 text-xs text-zinc-400">
              Simple toggle: &ldquo;In Stash&rdquo; or &ldquo;Out of Stock&rdquo;. Fast and zero
              maintenance.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStashMode('grams')}
            className={`rounded-xl border p-4 text-left transition ${
              settings.stashMode === 'grams'
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
            }`}
          >
            <div className="text-sm font-semibold text-zinc-100">Grams Mode</div>
            <div className="mt-1 text-xs text-zinc-400">
              Track remaining grams per tobacco with quick -15g / +25g controls and low-stock
              warnings.
            </div>
          </button>
        </div>

        {settings.stashMode === 'grams' && (
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <span className="text-xs text-zinc-300">Low-stock warning threshold (grams)</span>
            <input
              type="number"
              min={5}
              max={500}
              step={5}
              value={settings.lowStockGrams}
              onChange={(e) => updateSettings({ lowStockGrams: Math.max(1, Number(e.target.value)) })}
              className="w-24 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-right text-xs text-zinc-100"
            />
          </div>
        )}
      </section>

      {/* Profile & Alarm */}
      <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        <h2 className="text-base font-semibold text-zinc-100">Profile &amp; Alarm</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Default Export Author Name</label>
            <input
              value={settings.authorName}
              onChange={(e) => updateSettings({ authorName: e.target.value })}
              placeholder="Your name or nickname"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Alarm Sound</label>
            <div className="flex gap-2">
              <select
                value={settings.alarmTone}
                onChange={(e) => updateSettings({ alarmTone: e.target.value as AlarmTone })}
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="classic">Classic Alarm</option>
                <option value="chime">Bright Chime</option>
                <option value="pulse">Coal Pulse</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  alarmEngine.unlock();
                  alarmEngine.playPattern(settings.alarmTone, settings.alarmVolume);
                }}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Test
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs text-zinc-400">
            <span>Alarm Volume</span>
            <span>{Math.round(settings.alarmVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={settings.alarmVolume}
            onChange={(e) => updateSettings({ alarmVolume: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
          <span>Keep screen awake while timers are running (Wake Lock API)</span>
          <input
            type="checkbox"
            checked={settings.keepScreenAwake}
            onChange={(e) => updateSettings({ keepScreenAwake: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
        </label>
      </section>

      {/* MCP Access */}
      <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-violet-400" />
            <h2 className="text-base font-semibold text-zinc-100">MCP Access for AI Agents</h2>
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(MCP_SNIPPET);
              setCopiedMcp(true);
              window.setTimeout(() => setCopiedMcp(false), 2000);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            {copiedMcp ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedMcp ? 'Copied' : 'Copy Config'}
          </button>
        </div>
        <p className="text-xs text-zinc-400">
          Connect Claude Desktop, Cursor, or T3 Code to <code className="text-zinc-200">mcp/server.mjs</code>{' '}
          so an AI agent can inspect your available tobaccos and cook/save custom mixes. Supports
          either a local synced JSON file (<code className="text-zinc-200">SHISHA_DATA_FILE</code>)
          or direct Nextcloud WebDAV (<code className="text-zinc-200">SHISHA_WEBDAV_URL</code>).
        </p>
        <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-300">
          {MCP_SNIPPET}
        </pre>
      </section>

      {/* Data Reset */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-200">Reset Local Data</h2>
          <p className="text-xs text-zinc-500">Clear your local diary or restore starter sample data</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset diary with sample tobaccos and mixes?')) resetData(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restore Samples
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Clear all tobaccos and mixes from local storage?')) resetData(false);
            }}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            Clear All
          </button>
        </div>
      </section>
    </div>
  );
}
