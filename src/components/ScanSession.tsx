import { useState } from 'react';
import { ScanLine } from 'lucide-react';
import { sessionHash } from '../lib/sessionLink';
import { CameraView } from './CameraView';
import { Modal } from './Modal';

/**
 * Reads a shared session inside the app. The phone's own camera opens the link in its default
 * browser, which may not be the one with this diary.
 */
export function ScanSession() {
  const [open, setOpen] = useState(false);
  const [wrong, setWrong] = useState(0);

  const onCode = (text: string) => {
    const hash = sessionHash(text);
    if (!hash) {
      setWrong((n) => n + 1);
      return;
    }
    setOpen(false);
    window.location.hash = hash; // SharedSessionModal takes it from there
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setWrong(0);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
      >
        <ScanLine className="h-4 w-4" /> Scan
      </button>
      {open && (
        <Modal
          title="Scan a session"
          subtitle="Point the camera at the QR code on your friend's screen."
          size="sm"
          onClose={() => setOpen(false)}
        >
          <div className="space-y-4">
            {/* A new key starts the camera again after a code that isn't ours */}
            <CameraView key={wrong} kind="qr" onCode={onCode} />
            {wrong > 0 && (
              <p role="alert" className="text-center text-xs text-amber-300">
                That was another QR code, not a shared session.
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
