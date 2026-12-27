import { useState } from 'react';
import { Check, ScanBarcode } from 'lucide-react';
import { findByBarcode, withBarcode } from '../lib/barcode';
import { savePhoto, shrinkPhoto } from '../lib/blobStore';
import { useShishaStore } from '../store/useShishaStore';
import type { Tobacco } from '../types/shisha';
import { BarcodeCamera } from './BarcodeCamera';
import { PhotoButtons } from './PhotoButtons';
import { useTobaccoPhoto } from './TobaccoPhoto';

const BUTTON =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800';

/** Photo and barcode of a saved tobacco, added without opening the whole form. */
export function TobaccoExtras({
  tobacco,
  scannedPhoto,
}: {
  tobacco: Tobacco;
  /** Photo the pack was just recognized from */
  scannedPhoto?: Blob;
}) {
  const { data, patchTobacco } = useShishaStore();
  const photo = useTobaccoPhoto(tobacco.id);
  const [scanning, setScanning] = useState(false);
  const [usedScan, setUsedScan] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const codes = tobacco.barcodes ?? [];

  const keepPhoto = async (file: Blob) => {
    try {
      await savePhoto(tobacco.id, await shrinkPhoto(file));
      setMessage({ text: 'Photo saved on this device.' });
      if (file === scannedPhoto) setUsedScan(true);
    } catch {
      setMessage({ text: 'This photo could not be saved.', bad: true });
    }
  };

  const onCode = (code: string) => {
    setScanning(false);
    const other = findByBarcode(data.tobaccos, code);
    if (other && other.id !== tobacco.id) {
      setMessage({ text: `This barcode already belongs to ${other.brand} ${other.flavor}.`, bad: true });
      return;
    }
    patchTobacco(tobacco.id, { barcodes: withBarcode(codes, code) });
    setMessage({ text: 'Barcode saved. Scanning it opens this tobacco.' });
  };

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {scannedPhoto && !usedScan ? (
          <button type="button" onClick={() => void keepPhoto(scannedPhoto)} className={BUTTON}>
            <Check className="h-4 w-4" />
            {photo ? 'Replace the photo with this scan' : 'Keep the scanned photo'}
          </button>
        ) : (
          !photo && <PhotoButtons onPhoto={(file) => void keepPhoto(file)} className={BUTTON} />
        )}
        <button type="button" onClick={() => setScanning(true)} className={BUTTON}>
          <ScanBarcode className="h-4 w-4" />
          {codes.length > 0 ? 'Add another barcode' : 'Add barcode'}
        </button>
      </div>
      {codes.length > 0 && (
        <p className="break-words text-xs text-zinc-400">
          {codes.length === 1 ? 'Barcode' : 'Barcodes'}: {codes.join(', ')}
        </p>
      )}
      {message && (
        <p role="status" className={`text-xs ${message.bad ? 'text-amber-300' : 'text-emerald-300'}`}>
          {message.text}
        </p>
      )}
      {scanning && <BarcodeCamera onCode={onCode} onClose={() => setScanning(false)} />}
    </section>
  );
}
