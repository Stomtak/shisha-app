import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { shrinkPhoto } from '../lib/blobStore';
import { PhotoButtons } from './PhotoButtons';
import { useTobaccoPhoto } from './TobaccoPhoto';

/** undefined = leave the saved photo alone, null = remove it, Blob = replace it */
export type PhotoChange = Blob | null | undefined;

export function TobaccoPhotoField({
  tobaccoId,
  change,
  onChange,
}: {
  tobaccoId?: string;
  change: PhotoChange;
  onChange: (change: PhotoChange) => void;
}) {
  const saved = useTobaccoPhoto(tobaccoId);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);

  useEffect(() => {
    if (!change) {
      setPicked(null);
      return undefined;
    }
    const url = URL.createObjectURL(change);
    setPicked(url);
    return () => URL.revokeObjectURL(url);
  }, [change]);

  const shown = change === undefined ? saved : change === null ? null : picked;

  const read = async (file: File) => {
    setError('');
    setReading(true);
    try {
      onChange(await shrinkPhoto(file));
    } catch {
      setError('This photo could not be read. Try a JPG or PNG.');
    } finally {
      setReading(false);
    }
  };

  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-zinc-400">Photo</span>
      <div className="flex items-center gap-3">
        {shown && (
          <img
            src={shown}
            alt="Preview"
            className="h-20 w-20 shrink-0 rounded-xl border border-zinc-800 object-cover"
          />
        )}
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap gap-2">
            {reading ? (
              <span role="status" className="px-1 py-2 text-xs text-zinc-300">
                Reading...
              </span>
            ) : (
              <PhotoButtons
                onPhoto={(photo) => void read(photo)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              />
            )}
            {shown && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  onChange(tobaccoId ? null : undefined);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" /> Remove photo
              </button>
            )}
          </div>
          <p className="text-xs text-zinc-500">Photos are made smaller. If you turn on sync, they go only to your own storage.</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
