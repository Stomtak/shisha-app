const agent = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
export const isAndroid = () => /Android/.test(agent());
export const isPhone = () => isAndroid() || /iPhone|iPad/.test(agent());

/**
 * For fields that load a diary. Android filters by this list only when every entry is a known type:
 * with none, octet-stream or an ending it doesn't know, it shows everything, images first.
 * So these are types only, without endings.
 */
export const DIARY_FILES =
  'application/zip,application/x-zip-compressed,application/json,text/plain,text/json';

/**
 * Android browsers refuse to share .json and .zip with "Permission denied", although canShare()
 * allows them. So it goes out as .txt there. The content is the same and loading doesn't look at
 * the name.
 */
export function fileToShare(json: string, name: string, android = isAndroid()): File {
  return android
    ? new File([json], `${name}.txt`, { type: 'text/plain' })
    : new File([json], `${name}.json`, { type: 'application/json' });
}

export const canShareJson = () =>
  isPhone() && !!navigator.canShare?.({ files: [fileToShare('{}', 'shisha-diary')] });

/** Opens the phone's share menu. False when the user closed it. */
export async function shareJson(json: string, name: string): Promise<boolean> {
  try {
    await navigator.share({ files: [fileToShare(json, name)] });
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return false;
    throw err;
  }
}

export const downloadJson = (json: string, name: string) =>
  downloadFile(new Blob([json], { type: 'application/json' }), `${name}.json`);

export function downloadFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
