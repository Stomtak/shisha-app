import { Bot, Check, Copy, RotateCcw, Sliders } from 'lucide-react';
import { useState } from 'react';
import { useFeatures } from '../store/useFeatures';
import { useShishaStore } from '../store/useShishaStore';
import type { StashMode } from '../types/shisha';
import { AppFooter } from './AppFooter';
import { SettingsAlarm } from './SettingsAlarm';
import { SettingsFeatures } from './SettingsFeatures';
import { SettingsNumberField } from './SettingsNumberField';
import { SettingsLeaf } from './SettingsPreferences';
import { SettingsRatingScale } from './SettingsRatingScale';
import { SettingsBowls, SettingsPrices } from './SettingsStock';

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
  const on = useFeatures();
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
          What you use, your stash and ratings, profile and access for AI agents
        </p>
      </div>

      <SettingsFeatures />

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
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <span className="text-xs text-zinc-300">Low-stock warning threshold (grams)</span>
            <SettingsNumberField
              label="Low-stock warning threshold in grams"
              value={settings.lowStockGrams}
              min={1}
              max={500}
              onCommit={(lowStockGrams) => updateSettings({ lowStockGrams })}
            />
          </div>
        )}
      </section>

      <SettingsLeaf />
      <SettingsBowls />
      <SettingsPrices />
      <SettingsRatingScale />
      {on.timers && <SettingsAlarm />}

      {/* Profile */}
      <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        <h2 className="text-base font-semibold text-zinc-100">Profile</h2>
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-400">Your name, shown when you share your diary or a session</span>
          <input
            value={settings.authorName}
            onChange={(e) => updateSettings({ authorName: e.target.value })}
            placeholder="Your name or nickname"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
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
              if (window.confirm('Replace everything, including your sessions, with sample tobaccos and mixes?')) resetData(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restore Samples
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Clear all tobaccos, mixes and sessions from this browser?')) resetData(false);
            }}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            Clear All
          </button>
        </div>
      </section>

      {/* On a computer this is in the sidebar */}
      <div className="md:hidden">
        <AppFooter />
      </div>
    </div>
  );
}
