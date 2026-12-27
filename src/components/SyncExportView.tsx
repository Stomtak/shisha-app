import {
  Check,
  Cloud,
  Copy,
  Download,
  RefreshCw,
  Share2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { useFeatures } from '../store/useFeatures';
import { buildExportBundle, parseImportPayload } from '../lib/storage';
import { DIARY_FILES, canShareJson, downloadJson, shareJson } from '../lib/shareFile';
import { isLocalFileSyncSupported } from '../lib/sync/localfile';
import { useShishaStore } from '../store/useShishaStore';
import type { ExportBundle, ImportStrategy, SyncProviderType } from '../types/shisha';
import { builtInClientId, cleanClientId, clearGoogleToken, googleTokenRemainingMs } from '../lib/sync/gdrive';
import { getWebDavDeviceId } from '../lib/sync/webdav';
import { GoogleDriveHelp } from './GoogleDriveHelp';
import { LocalFileSync } from './LocalFileSync';

export function SyncExportView() {
  const { data, syncStatus, updateSettings, importBundle, syncNow } = useShishaStore();

  // Export state
  const [includeTobaccos, setIncludeTobaccos] = useState(true);
  const mixesOn = useFeatures().mixes;
  const [includeMixes, setIncludeMixes] = useState(true);
  const [includeStash, setIncludeStash] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  // Import state
  const [importText, setImportText] = useState('');
  const [previewBundle, setPreviewBundle] = useState<ExportBundle | null>(null);
  const [importAuthor, setImportAuthor] = useState('');
  const [importStrategy, setImportStrategy] = useState<ImportStrategy>('friend-ratings');
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const makeBundleJson = () =>
    JSON.stringify(
      buildExportBundle(data, {
        includeTobaccos,
        includeMixes: includeMixes && mixesOn,
        includeStash,
        author: data.settings.authorName.trim() || 'Friend',
      }),
      null,
      2,
    );

  const exportName = () => `shisha-diary-${new Date().toISOString().slice(0, 10)}`;

  const handleDownloadExport = () => downloadJson(makeBundleJson(), exportName());

  const handleShareExport = async () => {
    setShareError(null);
    try {
      await shareJson(makeBundleJson(), exportName());
    } catch {
      setShareError('This phone did not allow sharing the file. Use Download JSON instead.');
    }
  };

  const handleCopyExport = async () => {
    await navigator.clipboard.writeText(makeBundleJson());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleParseText = (raw: string) => {
    setImportText(raw);
    setImportError(null);
    setImportMessage(null);
    if (!raw.trim()) {
      setPreviewBundle(null);
      return;
    }
    try {
      const bundle = parseImportPayload(raw);
      setPreviewBundle(bundle);
      setImportAuthor(bundle.author);
    } catch (err) {
      setPreviewBundle(null);
      setImportError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    const text = await file.text();
    handleParseText(text);
  };

  const handleApplyImport = () => {
    if (!previewBundle) return;
    const res = importBundle(previewBundle, importStrategy, importAuthor);
    setImportMessage(
      `Imported: +${res.addedTobaccos} tobaccos (${res.updatedTobaccos} updated), +${res.addedMixes} mixes (${res.updatedMixes} updated).`,
    );
    setPreviewBundle(null);
    setImportText('');
  };

  const provider = data.settings.syncProvider;

  const fileByHand = provider === 'localfile' && !isLocalFileSyncSupported();
  const builtIn = builtInClientId();
  const typedClientId = data.settings.gdrive?.clientId.trim() ?? '';
  const ownClient = typedClientId !== '' && cleanClientId(typedClientId) !== builtIn;
  const googleFields = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs text-zinc-400">Client ID</label>
        <input
          value={data.settings.gdrive?.clientId ?? ''}
          onChange={(e) =>
            updateSettings({
              gdrive: { ...data.settings.gdrive!, clientId: e.target.value },
            })
          }
          onBlur={(e) => {
            const clientId = cleanClientId(e.target.value);
            if (clientId && clientId !== e.target.value)
              updateSettings({ gdrive: { ...data.settings.gdrive!, clientId } });
          }}
          aria-label="Client ID"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="1234567890-xxxx.apps.googleusercontent.com"
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
        />
        {data.settings.gdrive?.clientId.trim() && !cleanClientId(data.settings.gdrive.clientId) && (
          <p className="mt-1 text-xs text-amber-300">
            This is not a whole Client ID. It starts with a number and ends with
            .apps.googleusercontent.com.
          </p>
        )}
      </div>
      <div>
        <label className="mb-1 block text-xs text-zinc-400">Sync File Name</label>
        <input
          value={data.settings.gdrive?.fileName ?? 'shisha-diary.json'}
          onChange={(e) =>
            updateSettings({
              gdrive: { ...data.settings.gdrive!, fileName: e.target.value },
            })
          }
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-100">Share, Export &amp; Cloud Sync</h1>
        <p className="text-xs text-zinc-400">
          Export your tobacco ratings for friends, import theirs, or enable zero-backend cloud sync
        </p>
      </div>

      {/* Export & Import Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Export Card */}
        <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-rose-400" />
            <h2 className="text-base font-semibold text-zinc-100">Export My Diary</h2>
          </div>
          <p className="text-xs text-zinc-400">
            Generate a portable JSON file your friends can import into their diary to see your
            ratings and recipes.
          </p>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Your name, shown to friends when you share something</label>
            <input
              value={data.settings.authorName}
              onChange={(e) => updateSettings({ authorName: e.target.value })}
              placeholder="e.g. Honza"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2 text-xs text-zinc-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeTobaccos}
                onChange={(e) => setIncludeTobaccos(e.target.checked)}
                className="accent-rose-500"
              />
              Include Tobaccos ({data.tobaccos.filter((t) => !t.deleted).length})
            </label>
            {mixesOn && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeMixes}
                  onChange={(e) => setIncludeMixes(e.target.checked)}
                  className="accent-rose-500"
                />
                Include Mixes ({data.mixes.filter((m) => !m.deleted).length})
              </label>
            )}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeStash}
                onChange={(e) => setIncludeStash(e.target.checked)}
                className="accent-rose-500"
              />
              Include my stash availability / grams (useful for backup or MCP)
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownloadExport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              <Download className="h-4 w-4" /> Download JSON
            </button>
            <button
              type="button"
              onClick={handleCopyExport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied!' : 'Copy JSON'}
            </button>
            {canShareJson() && (
              <button
                type="button"
                onClick={() => void handleShareExport()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Share2 className="h-4 w-4" /> Send to an app
              </button>
            )}
          </div>
          {shareError && <p className="text-xs text-rose-300">{shareError}</p>}
        </section>

        {/* Import Card */}
        <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-violet-400" />
            <h2 className="text-base font-semibold text-zinc-100">Import Friend&apos;s Diary</h2>
          </div>

          <div className="flex items-center gap-2">
            <label className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
              Choose File
              <input
                type="file"
                accept={DIARY_FILES}
                aria-label="Friend's diary file"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <span className="text-xs text-zinc-500">or paste JSON below</span>
          </div>

          <textarea
            rows={4}
            value={importText}
            onChange={(e) => handleParseText(e.target.value)}
            placeholder='Paste exported JSON here...'
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
          />

          {importError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              {importError}
            </div>
          )}

          {importMessage && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs text-emerald-300">
              {importMessage}
            </div>
          )}

          {previewBundle && (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-xs text-zinc-300">
                Found <span className="font-semibold text-zinc-100">{previewBundle.tobaccos.length}</span>{' '}
                tobaccos and{' '}
                <span className="font-semibold text-zinc-100">{previewBundle.mixes.length}</span>{' '}
                mixes.
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Author Label</label>
                  <input
                    value={importAuthor}
                    onChange={(e) => setImportAuthor(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Import Mode</label>
                  <select
                    value={importStrategy}
                    onChange={(e) => setImportStrategy(e.target.value as ImportStrategy)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="friend-ratings">Add as Friend Ratings (keep mine)</option>
                    <option value="merge-keep-mine">Add only new items</option>
                    <option value="merge-overwrite">Merge &amp; overwrite matching</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplyImport}
                className="w-full rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Import Into My Diary
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Zero-Backend Cloud Auto-Sync */}
      <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                Zero-Backend Cloud Auto-Sync
              </h2>
              <p className="text-xs text-zinc-400">
                Syncs directly from your browser using last-write-wins entity merging
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={provider === 'none' || fileByHand || syncStatus.state === 'syncing'}
            onClick={() => void syncNow(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`}
            />
            {syncStatus.state === 'syncing' ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { id: 'none', label: 'Disabled' },
              { id: 'webdav', label: 'Nextcloud / WebDAV' },
              { id: 'gdrive', label: 'Google Drive' },
              { id: 'localfile', label: 'Local Sync File' },
            ] as Array<{ id: SyncProviderType; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateSettings({ syncProvider: opt.id })}
              className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                provider === opt.id
                  ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {provider !== 'none' && !fileByHand && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={data.settings.autoSyncEnabled}
              onChange={(e) => updateSettings({ autoSyncEnabled: e.target.checked })}
              className="accent-sky-500"
            />
            Auto-sync automatically after edits (2.5s debounce)
          </label>
        )}

        {provider === 'webdav' && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-zinc-400">
                WebDAV Base URL (Nextcloud: https://cloud.example.com/remote.php/dav/files/USERNAME)
              </label>
              <input
                value={data.settings.webdav?.url ?? ''}
                onChange={(e) =>
                  updateSettings({
                    webdav: { ...data.settings.webdav!, url: e.target.value },
                  })
                }
                placeholder="https://nextcloud.example.com/remote.php/dav/files/user"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Username</label>
              <input
                value={data.settings.webdav?.username ?? ''}
                onChange={(e) =>
                  updateSettings({
                    webdav: { ...data.settings.webdav!, username: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">App Password</label>
              <input
                type="password"
                value={data.settings.webdav?.password ?? ''}
                onChange={(e) =>
                  updateSettings({
                    webdav: { ...data.settings.webdav!, password: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-zinc-400">Remote File Path</label>
              <input
                value={data.settings.webdav?.filePath ?? '/ShishaApp/shisha-diary.json'}
                onChange={(e) =>
                  updateSettings({
                    webdav: { ...data.settings.webdav!, filePath: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>
            <p className="sm:col-span-2 text-[11px] text-zinc-500">
              Each device writes its own file next to this path (this device:{' '}
              <span className="font-mono text-zinc-400">{getWebDavDeviceId()}</span>) to avoid lock
              conflicts and merges all devices on sync. Peer files inactive for 6+ months are merged
              and moved to trash automatically. Nextcloud WebDAV from a browser requires CORS
              headers allowing this app&apos;s origin, or use Local Sync File with the Nextcloud
              desktop client.
            </p>
          </div>
        )}

        {provider === 'gdrive' && (() => {
          const activeClientId = typedClientId || builtIn;
          const remainingMs = activeClientId ? googleTokenRemainingMs(activeClientId) : 0;
          const remainingMin = Math.ceil(remainingMs / 60_000);
          return (
          <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
            {builtIn ? (
              <>
                <p className="text-xs text-zinc-300">
                  Your diary goes into a hidden folder in your own Google Drive. Only this app can open
                  it. Press <strong className="text-zinc-100">Sync Now</strong> and sign in with Google.
                </p>
                {remainingMs > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                    <span>Signed in to Google (about {remainingMin} min left, stays signed in if you close the tab).</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearGoogleToken();
                        updateSettings({ gdrive: { ...data.settings.gdrive! } });
                      }}
                      className="rounded-md border border-emerald-500/40 px-2 py-0.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-500">
                    Google tokens last about 1 hour in apps without a server. Staying signed in works across tab reloads until then; afterwards press Sync Now to renew.
                  </p>
                )}
                <details open={ownClient || undefined}>
                  <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-200">
                    Use my own Client ID
                  </summary>
                  <div className="mt-3 space-y-3">
                    <p className="text-xs text-zinc-400">
                      You don&apos;t need this. Devices with a different Client ID don&apos;t see each
                      other&apos;s data. Leave it empty to use the one from the app.
                    </p>
                    <GoogleDriveHelp />
                    {googleFields}
                  </div>
                </details>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 basis-48 text-xs text-zinc-300">
                    Your diary goes into a hidden folder that only this app can open. Google needs a
                    free Client ID for it.
                  </p>
                  <GoogleDriveHelp />
                </div>
                {googleFields}
              </>
            )}
          </div>
          );
        })()}

        {provider === 'localfile' && <LocalFileSync />}

        {syncStatus.error && !fileByHand && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {syncStatus.error}
          </div>
        )}
        {syncStatus.lastSyncedAt && syncStatus.state === 'ok' && (
          <div className="text-xs text-emerald-400">
            Last synced: {new Date(syncStatus.lastSyncedAt).toLocaleString()}
          </div>
        )}
        {syncStatus.state === 'syncing' && syncStatus.photoProgress && (
          <div className="text-xs text-zinc-300">
            Photos: {syncStatus.photoProgress.done} of {syncStatus.photoProgress.total}
          </div>
        )}
        {syncStatus.photoNote && syncStatus.state === 'ok' && (
          <div className="text-xs text-amber-300">{syncStatus.photoNote}</div>
        )}
      </section>
    </div>
  );
}
