import { useEffect, useRef, useState } from 'react';
import { CameraOff } from 'lucide-react';
import { scanWithCamera, type CameraProblem } from '../lib/barcode';

const PROBLEMS: Record<CameraProblem, string> = {
  https: 'The camera only works over a secure connection. Open the app with https:// in front.',
  none: 'No camera found on this device.',
  denied: 'The camera is blocked. Allow it for this site in the browser settings, then try again.',
  busy: 'The camera is being used by another app. Close that app, then try again.',
  other: 'The camera could not be started.',
};

/** The camera picture with a frame to aim, and what to do when it doesn't work. */
export function CameraView({ kind, onCode }: { kind: 'barcode' | 'qr'; onCode: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [status, setStatus] = useState<'starting' | 'looking' | CameraProblem>('starting');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!videoRef.current) return undefined;
    setStatus('starting');
    return scanWithCamera(
      videoRef.current,
      {
        ready: () => setStatus('looking'),
        code: (code) => onCodeRef.current(code),
        problem: setStatus,
      },
      kind,
    );
  }, [attempt, kind]);

  const problem = status === 'starting' || status === 'looking' ? null : PROBLEMS[status];

  return (
    <>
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
            className={`pointer-events-none absolute rounded-xl border-2 border-rose-400/80 ${
              kind === 'qr' ? 'inset-y-6 left-1/2 aspect-square -translate-x-1/2' : 'inset-x-8 inset-y-1/4'
            }`}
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
            : `Hold the ${kind === 'qr' ? 'QR code' : 'barcode'} inside the frame. It is read by itself.`}
        </p>
      )}
    </>
  );
}
