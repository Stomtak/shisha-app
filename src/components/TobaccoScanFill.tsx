import { Check, ScanBarcode, X } from 'lucide-react';
import { PhotoButtons } from './PhotoButtons';

const BUTTON =
  'inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800';

function Added({ text, onRemove, label }: { text: string; onRemove: () => void; label: string }) {
  return (
    <li className="flex items-center gap-2 text-xs text-zinc-200">
      <Check className="h-4 w-4 shrink-0 text-emerald-400" />
      <span className="min-w-0 flex-1 break-words">{text}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={label}
        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}

/** Top of the form for a new tobacco: fills it in from the pack in the user's hand. */
export function TobaccoScanFill({
  named,
  hasPhoto,
  barcodes,
  onBarcode,
  onPackPhoto,
  onRemovePhoto,
  onRemoveBarcode,
}: {
  /** Brand and flavor are filled in, so a barcode only gets attached */
  named: boolean;
  hasPhoto: boolean;
  barcodes: string[];
  onBarcode: () => void;
  onPackPhoto: (photo: File) => void;
  onRemovePhoto: () => void;
  onRemoveBarcode: (code: string) => void;
}) {
  return (
    <section className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
      <h3 className="text-xs font-medium text-zinc-300">Fill it in from the pack</h3>
      <div className="flex flex-wrap gap-2">
        <PhotoButtons onPhoto={onPackPhoto} className={BUTTON} />
        <button type="button" onClick={onBarcode} className={BUTTON}>
          <ScanBarcode className="h-4 w-4 shrink-0" />
          {named ? 'Add barcode for next time' : 'Scan barcode'}
        </button>
      </div>
      {(hasPhoto || barcodes.length > 0) && (
        <ul className="space-y-1">
          {hasPhoto && (
            <Added
              text="The photo will be saved with this tobacco."
              onRemove={onRemovePhoto}
              label="Don't save the photo"
            />
          )}
          {barcodes.map((code) => (
            <Added
              key={code}
              text={`Barcode ${code} will open this tobacco next time.`}
              onRemove={() => onRemoveBarcode(code)}
              label={`Remove barcode ${code}`}
            />
          ))}
        </ul>
      )}
      {barcodes.length > 0 && !named && (
        <p className="text-xs text-zinc-400">
          The number alone doesn&apos;t say what is inside. Take a photo of the pack or type the name.
        </p>
      )}
    </section>
  );
}
