import { useState } from 'react';
import { Check, Copy, QrCode as QrIcon, Share2 } from 'lucide-react';
import { encodeSessionLink } from '../lib/sessionLink';
import { useShishaStore } from '../store/useShishaStore';
import type { SmokeSession } from '../types/shisha';
import { Modal } from './Modal';
import { QrCode } from './QrCode';

const ACTION =
  'inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800';

function ShareSession({ session, onClose }: { session: SmokeSession; onClose: () => void }) {
  const { data, updateSettings } = useShishaStore();
  const { authorName } = data.settings;
  const [copied, setCopied] = useState<'yes' | 'blocked' | null>(null);
  const link = encodeSessionLink(session, authorName, window.location.origin + window.location.pathname);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('yes');
    } catch {
      setCopied('blocked');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: session.title, url: link });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) await copy();
    }
  };

  return (
    <Modal
      title="Share this session"
      subtitle={session.title}
      size="sm"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={() => void copy()} className={ACTION}>
            {copied === 'yes' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            {copied === 'yes' ? 'Copied' : 'Copy link'}
          </button>
          {'share' in navigator && (
            <button type="button" onClick={() => void share()} className={ACTION}>
              <Share2 className="h-4 w-4" /> Send link
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <QrCode text={link} label={`QR code with the session ${session.title}`} />
        <p className="text-center text-sm text-zinc-300">
          Everyone who scans it can add this session to their own diary and rate it themselves.
        </p>
        {session.packedBy ? (
          <p className="text-center text-xs text-zinc-400">Packed by {session.packedBy}</p>
        ) : (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-400">
              Your name, shown as who packed it
            </span>
            <input
              value={authorName}
              maxLength={60}
              onChange={(e) => updateSettings({ authorName: e.target.value })}
              placeholder="e.g. Honza"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </label>
        )}
        <p className="text-center text-xs text-zinc-400">
          Your rating, your notes and who you smoked with are not shared.
        </p>
        {copied === 'blocked' && (
          <p className="select-all break-all rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-xs text-zinc-300">
            {link}
          </p>
        )}
      </div>
    </Modal>
  );
}

export function ShareSessionButton({ session, className }: { session: SmokeSession; className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Share ${session.title} session`}
        title="Share with a QR code"
        className={className}
      >
        <QrIcon className="h-4 w-4" />
      </button>
      {open && <ShareSession session={session} onClose={() => setOpen(false)} />}
    </>
  );
}
