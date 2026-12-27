import type { OcrReply, OcrRequest } from './ocrWorker';

export interface ReadProgress {
  stage: 'loading' | 'reading';
  /** 0..1, only while reading */
  done: number;
}

class PhotoError extends Error {
  override name = 'PhotoError';
}

/** Longest side the photo is searched at. The second try finds smaller print, but takes longer. */
const SIDES = [960, 1600];
const IDLE_MS = 60_000;

let worker: Worker | null = null;
let idle = 0;

function stopWorker(): void {
  window.clearTimeout(idle);
  worker?.terminate();
  worker = null;
}

function recognize(
  photo: ImageBitmap,
  side: number,
  onProgress: (progress: ReadProgress) => void,
  signal: AbortSignal,
): Promise<string> {
  window.clearTimeout(idle);
  worker ??= new Worker(new URL('./ocrWorker.ts', import.meta.url), { type: 'module' });
  const current = worker;
  return new Promise<string>((resolve, reject) => {
    const fail = (reason: unknown) => {
      stopWorker();
      reject(reason);
    };
    signal.addEventListener('abort', () => fail(signal.reason), { once: true });
    current.onerror = (e) => fail(new Error(e.message || 'The text reader stopped.'));
    current.onmessage = ({ data }: MessageEvent<OcrReply>) => {
      if (data.type === 'progress') onProgress({ stage: data.stage, done: data.done });
      else if (data.type === 'error') fail(new Error(data.message));
      else resolve(data.lines.map((line) => line.text).join('\n'));
    };
    const request: OcrRequest = { photo, side };
    current.postMessage(request, [photo]);
  });
}

/**
 * Reads the text on a photo inside the browser. The models come from this app's own server and
 * the photo is not sent anywhere. Looks again more closely until `isEnough` says yes.
 */
export async function readPackPhoto(
  photo: Blob,
  {
    onProgress,
    isEnough,
    signal,
  }: {
    onProgress: (progress: ReadProgress) => void;
    isEnough: (text: string) => boolean;
    signal: AbortSignal;
  },
): Promise<string> {
  onProgress({ stage: 'loading', done: 0 });
  let text = '';
  for (const [i, side] of SIDES.entries()) {
    const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' }).catch(() => {
      throw new PhotoError('This file could not be opened as a photo.');
    });
    signal.throwIfAborted();
    const found = await recognize(
      bitmap,
      side,
      (p) => onProgress(p.stage === 'loading' ? p : { ...p, done: (i + p.done) / SIDES.length }),
      signal,
    );
    signal.throwIfAborted();
    if (isEnough(found)) {
      text = found;
      break;
    }
    // Keep the reading with more in it
    if (found.length > text.length) text = found;
  }
  idle = window.setTimeout(stopWorker, IDLE_MS); // the models take a lot of memory
  return text;
}
