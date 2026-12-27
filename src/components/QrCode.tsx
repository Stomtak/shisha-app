import { useEffect, useState } from 'react';

const QUIET = 4;

/** A QR code, dark on white with an empty border, because scanners need both. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const [code, setCode] = useState<{ path: string; size: number } | 'failed' | null>(null);

  useEffect(() => {
    let active = true;
    import('@zxing/library')
      .then(({ QRCodeDecoderErrorCorrectionLevel: Level, QRCodeEncoder }) => {
        const matrix = QRCodeEncoder.encode(text, Level.L).getMatrix();
        const size = matrix.getWidth();
        let path = '';
        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            if (matrix.get(x, y) === 1) path += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
          }
        }
        if (active) setCode({ path, size: size + 2 * QUIET });
      })
      .catch(() => active && setCode('failed'));
    return () => {
      active = false;
    };
  }, [text]);

  if (code === 'failed') {
    return <p className="text-center text-sm text-amber-300">The code could not be made. Share the link instead.</p>;
  }
  return (
    <div className="mx-auto aspect-square w-full max-w-80 overflow-hidden rounded-xl bg-white">
      {code && (
        <svg role="img" aria-label={label} viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges" className="h-full w-full">
          <path d={code.path} fill="#000" />
        </svg>
      )}
    </div>
  );
}
