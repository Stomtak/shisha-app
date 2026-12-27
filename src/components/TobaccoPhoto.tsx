import { useEffect, useState } from 'react';
import { loadPhoto, onPhotoChange } from '../lib/blobStore';

/** Object URL of the saved photo, or null. */
export function useTobaccoPhoto(tobaccoId: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!tobaccoId) return undefined;
    let current: string | null = null;
    let active = true;
    const show = (blob: Blob | undefined) => {
      if (!active) return;
      if (current) URL.revokeObjectURL(current);
      current = blob ? URL.createObjectURL(blob) : null;
      setUrl(current);
    };
    const load = () => void loadPhoto(tobaccoId).then(show, () => show(undefined));
    load();
    const stop = onPhotoChange((id) => {
      if (id === tobaccoId) load();
    });
    return () => {
      active = false;
      stop();
      if (current) URL.revokeObjectURL(current);
    };
  }, [tobaccoId]);
  return url;
}

/** The saved photo, or nothing when there is none. */
export function TobaccoPhoto({
  tobaccoId,
  alt,
  className,
}: {
  tobaccoId: string;
  alt: string;
  className: string;
}) {
  const url = useTobaccoPhoto(tobaccoId);
  return url ? <img src={url} alt={alt} className={className} /> : null;
}
