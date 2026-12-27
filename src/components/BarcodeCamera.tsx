import { useEffect, useRef, useState } from 'react';
import { CameraOff } from 'lucide-react';
import { parseTypedBarcode, scanWithCamera, type CameraProblem } from '../lib/barcode';
import { Modal } from './Modal';

const PROBLEMS: Record<CameraProblem, string> = {
  https: 'The camera only works over a secure connection. Open the app with https:// in front.',
  none: 'No camera found on this device.',
  denied: 'The camera is blocked. Allow it for this site in the browser settings, then try again.',
  busy: 'The camera is being used by another app. Close that app, then try again.',
  other: 'The camera could not be started.',
};

export function BarcodeCamera({
  onCode,
  onClose,
}: {
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [status, setStatus] = useState<'starting' | 'looking' | CameraProblem>('starting');
  const [attempt, setAttempt] = useState(0);
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState('');

  useEffect(() => {
    if (!videoRef.current) return undefined;
    setStatus('starting');
    return scanWithCamera(videoRef.current, {
      ready: () => setStatus('looking'),
      code: (code) => onCodeRef.current(code),
      problem: setStatus,
    });
  }, [attempt]);

  const problem = status === 'starting' || status === 'looking' ? null : PROBLEMS[status];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = parseTypedBarcode(typed);
    if ('error' in result) setTypedError(result.error);
    else onCode(result.code);
  };

  return (
    <Modal title="Scan barcode" size="sm" onClose={onClose}>
      <div className="space-y-4">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
          <video
            ref={videoRef}
            muted
            playsInline
            aria-label="Camera picture"
            className={`h-full w-full object-cover ${problem ? 'invisible' : ''}`}
          />
          {status === 'looking' && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-8 inset-y-1/4 rounded-xl border-2 border-rose-400/80"
            />
          )}
          {problem && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center">
              <CameraOff className="h-7 w-7 text-zinc-500" />
              <p role="alert" className="text-sm text-zinc-200">
                {problem}
              </p>
              {status !== 'https' && (
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
        {!problem && (
          <p role="status" className="text-center text-xs text-zinc-400">
            {status === 'starting'
              ? 'Starting the camera...'
              : 'Hold the barcode inside the frame. It is read by itself.'}
          </p>
        )}

        <form onSubmit={submit} className="border-t border-zinc-800 pt-4">
          <label htmlFor="barcode-typed" className="mb-1 block text-xs font-medium text-zinc-400">
            Or type the number under the bars
          </label>
          <div className="flex gap-2">
            <input
              id="barcode-typed"
              value={typed}
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 4006381333931"
              aria-describedby={typedError ? 'barcode-error' : undefined}
              onChange={(e) => {
                setTyped(e.target.value);
                setTypedError('');
              }}
              className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!typed.trim()}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-40"
            >
              Use
            </button>
          </div>
          {typedError && (
            <p id="barcode-error" role="alert" className="mt-1.5 text-xs text-amber-300">
              {typedError}
            </p>
          )}
        </form>
      </div>
    </Modal>
  );
}
