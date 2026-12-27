import { Camera, Images } from 'lucide-react';

/**
 * Two separate buttons, because some phones open only the gallery for a plain photo field.
 * Computers get just the file button.
 */
export function PhotoButtons({
  onPhoto,
  disabled = false,
  className,
}: {
  onPhoto: (photo: File) => void;
  disabled?: boolean;
  className: string;
}) {
  const field = (camera: boolean) => (
    <input
      type="file"
      accept="image/*"
      {...(camera ? { capture: 'environment' as const } : {})}
      disabled={disabled}
      className="sr-only"
      onChange={(e) => {
        const photo = e.target.files?.[0];
        e.target.value = ''; // so the same photo can be chosen again
        if (photo) onPhoto(photo);
      }}
    />
  );
  const style = `${className} cursor-pointer focus-within:border-rose-500`;
  return (
    <>
      <label className={`${style} pointer-fine:hidden`}>
        <Camera className="h-4 w-4 shrink-0" /> Take a photo
        {field(true)}
      </label>
      <label className={style}>
        <Images className="h-4 w-4 shrink-0" />
        <span className="pointer-fine:hidden">From gallery</span>
        <span className="hidden pointer-fine:inline">Choose a photo</span>
        {field(false)}
      </label>
    </>
  );
}
