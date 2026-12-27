import { Download, FolderSync, Share2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { forFile } from '../lib/sync/engine';
import {
  boundLocalFile,
  isLocalFileSyncSupported,
  pickLocalSyncFile,
} from '../lib/sync/localfile';
import { packSyncZip, readSyncFile } from '../lib/sync/syncZip';
import { DIARY_FILES, canShareJson, downloadFile, isAndroid, isPhone, shareJson } from '../lib/shareFile';
import { useShishaStore } from '../store/useShishaStore';

const FILE_NAME = 'shisha-diary';
const primary =
  'inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700';
const secondary =
  'inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800';

const message = (err: unknown) => (err instanceof Error ? err.message : 'The file could not be used.');

/** The browser keeps the file open and syncs with it on its own. */
function BoundFile() {
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void boundLocalFile().then((file) => setName(file?.name ?? null));
  }, []);

  const pick = async (mode: 'open' | 'create') => {
    setError(null);
    try {
      const picked = await pickLocalSyncFile(mode);
      if (picked) setName(picked);
    } catch (err) {
      setError(message(err));
    }
  };

  return (
    <>
      <p className="text-xs text-zinc-400">
        Choose one file in a folder that your devices share, for example through Syncthing or
        Nextcloud. Then press Sync Now.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void pick('create')} className={primary}>
          <FolderSync className="h-4 w-4 text-sky-400" /> Create sync file
        </button>
        <button type="button" onClick={() => void pick('open')} className={secondary}>
          Open existing sync file
        </button>
      </div>
      {name && <p className="break-all text-xs text-emerald-400">Sync file: {name}</p>}
      {error && <p className="text-xs text-rose-300">{error}</p>}
    </>
  );
}

/** For browsers that can't keep a file open: load it, then save it back. */
function FileByHand({ only }: { only: boolean }) {
  const { data, mergeSyncFile } = useShishaStore();
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const android = isAndroid();
  const phone = isPhone();
  const canShare = canShareJson();

  const load = async (file: File) => {
    try {
      const remote = await readSyncFile(file);
      if (!remote) throw new Error('This file is empty.');
      await mergeSyncFile(remote);
      setNote({ text: `Loaded ${file.name}. Save the file now so your other devices get your changes too.` });
    } catch (err) {
      setNote({ text: message(err), bad: true });
    }
  };

  const save = async () => {
    try {
      downloadFile(await packSyncZip(await forFile(data)), `${FILE_NAME}.zip`);
      setNote({ text: 'Saved to your downloads as a ZIP with your diary and photos.' });
    } catch (err) {
      setNote({ text: message(err), bad: true });
    }
  };

  const share = async () => {
    try {
      // One text file with the photos written inside, because Android doesn't let a ZIP through
      if (!(await shareJson(JSON.stringify(await forFile(data)), FILE_NAME))) return;
      setNote({ text: 'Done. The file has your diary and photos. Load it on the other device.' });
    } catch {
      setNote({ text: 'This phone did not allow sharing the file. Use Save sync file instead.', bad: true });
    }
  };

  return (
    <>
      <p className="text-xs text-zinc-300">
        {only && "This browser can't sync with a file on its own, so you do it in two taps. "}
        Load the sync file from your other device, then save it back. It is a ZIP with your diary and
        photos. Loading adds the changes and keeps yours.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => input.current?.click()} className={primary}>
          <Upload className="h-4 w-4 text-sky-400" /> 1. Load sync file
        </button>
        <button type="button" onClick={() => void save()} className={secondary}>
          <Download className="h-4 w-4" /> 2. Save sync file
        </button>
        {canShare && (
          <button type="button" onClick={() => void share()} className={secondary}>
            <Share2 className="h-4 w-4" /> Send to an app
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={DIARY_FILES}
        aria-label="Sync file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void load(file);
        }}
      />
      {note && (
        <p role="status" className={`break-words text-xs ${note.bad ? 'text-rose-300' : 'text-emerald-400'}`}>
          {note.text}
        </p>
      )}
      {only && android && (
        <p className="text-xs text-zinc-400">
          Want it to sync by itself? Open the app in Chrome 132 or newer. Brave and Firefox on Android
          don&apos;t allow it. Google Drive sync works here too.
        </p>
      )}
      {only && !phone && (
        <p className="text-xs text-zinc-400">
          Want it to sync by itself? Use Chrome or Edge. In Brave set{' '}
          <code className="break-all text-zinc-200">brave://flags/#file-system-access-api</code> to
          Enabled and restart it.
        </p>
      )}
    </>
  );
}

export function LocalFileSync() {
  return (
    <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
      {isLocalFileSyncSupported() ? (
        <>
          <BoundFile />
          <details>
            <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-200">
              Move a ZIP by hand
            </summary>
            <div className="mt-3 space-y-3">
              <FileByHand only={false} />
            </div>
          </details>
        </>
      ) : (
        <FileByHand only />
      )}
    </div>
  );
}
