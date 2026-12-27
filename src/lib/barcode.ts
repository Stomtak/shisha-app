import type { Tobacco } from '../types/shisha';

/** The last digit of EAN and UPC codes is calculated from the others. */
function checkDigitFits(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length - 1; i += 1) {
    const fromRight = digits.length - 1 - i;
    sum += Number(digits[i]) * (fromRight % 2 === 1 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === Number(digits.at(-1));
}

/** The short UPC-E form written out as the 12-digit UPC-A it stands for. */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [system, a, b, c, d, e, last, check] = code;
  const body =
    Number(last) <= 2
      ? `${a}${b}${last}0000${c}${d}${e}`
      : last === '3'
        ? `${a}${b}${c}00000${d}${e}`
        : last === '4'
          ? `${a}${b}${c}${d}00000${e}`
          : `${a}${b}${c}${d}${e}0000${last}`;
  const full = `${system}${body}${check}`;
  return checkDigitFits(full) ? full : null;
}

/** The same key for a UPC-A code and its EAN-13 form, which only adds a zero in front. */
export function barcodeKey(code: string): string {
  const clean = code.replace(/[\s-]/g, '').toUpperCase();
  return /^\d{12}$/.test(clean) ? `0${clean}` : clean;
}

export function findByBarcode(tobaccos: Tobacco[], code: string): Tobacco | undefined {
  const key = barcodeKey(code);
  return tobaccos.find((t) => !t.deleted && t.barcodes?.some((b) => barcodeKey(b) === key));
}

/** The barcodes with this one added, unless it is already there. */
export function withBarcode(barcodes: string[] | undefined, code: string): string[] {
  const own = barcodes ?? [];
  return own.some((b) => barcodeKey(b) === barcodeKey(code)) ? own : [...own, code];
}

export function parseTypedBarcode(text: string): { code: string } | { error: string } {
  const code = text.replace(/[\s-]/g, '');
  if (code.length < 4) return { error: 'Type the whole number printed under the bars.' };
  // Eight digits can be EAN-8 or UPC-E. Shop goods with EAN-8 never start with 0.
  const expanded = expandUpcE(code);
  if (expanded && (code.startsWith('0') || !checkDigitFits(code))) return { code: expanded };
  if (/^(\d{8}|\d{12}|\d{13})$/.test(code) && !checkDigitFits(code)) {
    return { error: 'This number has a typo somewhere. Please check it again.' };
  }
  return { code };
}

/** Bar and space widths of the digits 0 to 9 */
const DIGIT_WIDTHS = [
  [3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2],
  [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2],
];
/** Which of the six digits are mirrored gives the check digit (the index) for UPC-E. */
const CHECK_PATTERNS = [
  '000111', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010',
];

/** Widths of the dark and light stretches along one line of gray pixels, light first. */
function stripes(line: Uint8Array): number[] {
  let low = 255;
  let high = 0;
  for (const gray of line) {
    if (gray < low) low = gray;
    if (gray > high) high = gray;
  }
  if (high - low < 40) return [];
  const middle = (low + high) / 2;
  const runs = [0];
  let dark = false;
  for (const gray of line) {
    if (gray < middle !== dark) {
      dark = !dark;
      runs.push(0);
    }
    runs[runs.length - 1] += 1;
  }
  return runs;
}

/**
 * Finds a UPC-E barcode on one line of gray pixels and returns it as UPC-A.
 * The one in @zxing/library 0.21 loses the digits it has read, so it never finds any.
 */
export function readUpcE(line: Uint8Array): string | null {
  const runs = stripes(line);
  // 3 stripes at the start, 6 digits of 4 and 6 stripes at the end, with empty space around them
  for (let start = 1; start + 33 <= runs.length; start += 2) {
    const code = runs.slice(start, start + 33);
    const unit = code.reduce((sum, w) => sum + w, 0) / 51;
    const quiet = Math.min(runs[start - 1], runs[start + 33] ?? 0);
    if (unit < 1 || quiet < unit * 5) continue;
    if ([...code.slice(0, 3), ...code.slice(27)].some((w) => w < unit * 0.4 || w > unit * 1.8)) continue;

    let digits = '';
    let mirrored = '';
    for (let i = 3; i < 27; i += 4) {
      const widths = code.slice(i, i + 4);
      const digitUnit = widths.reduce((sum, w) => sum + w, 0) / 7;
      let best = { off: Infinity, digit: 0, flipped: false };
      DIGIT_WIDTHS.forEach((pattern, digit) => {
        for (const flipped of [false, true]) {
          const off = widths.reduce(
            (sum, w, n) => sum + Math.abs(w / digitUnit - pattern[flipped ? 3 - n : n]),
            0,
          );
          if (off < best.off) best = { off, digit, flipped };
        }
      });
      if (best.off > 2) break;
      digits += best.digit;
      mirrored += best.flipped ? '1' : '0';
    }
    if (digits.length < 6) continue;
    // Codes that start with 0 begin with a mirrored digit, codes that start with 1 do not
    const system = mirrored[0] === '1' ? '0' : '1';
    const pattern =
      system === '1' ? mirrored : mirrored.replace(/./g, (bit) => (bit === '1' ? '0' : '1'));
    const check = CHECK_PATTERNS.indexOf(pattern);
    const full = check < 0 ? null : expandUpcE(`${system}${digits}${check}`);
    if (full) return full;
  }
  return null;
}

/** Looks for UPC-E on a few lines across the picture, in both directions. */
function findUpcE(context: CanvasRenderingContext2D, width: number, height: number): string | null {
  for (let n = 1; n < 12; n += 1) {
    const { data } = context.getImageData(0, Math.round((height * n) / 12), width, 1);
    const line = new Uint8Array(width);
    for (let x = 0; x < width; x += 1) {
      line[x] = data[x * 4] * 0.299 + data[x * 4 + 1] * 0.587 + data[x * 4 + 2] * 0.114;
    }
    const code = readUpcE(line) ?? readUpcE(line.reverse());
    if (code) return code;
  }
  return null;
}

export type CameraProblem = 'https' | 'none' | 'denied' | 'busy' | 'other';

function cameraProblem(err: unknown): CameraProblem {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'other';
}

const SCAN_EVERY_MS = 120;
const MAX_SCAN_WIDTH = 1280;

/**
 * Shows the camera in the video element and looks for a barcode or QR code until it finds one.
 * The returned function stops everything, also while the camera is still starting.
 */
export function scanWithCamera(
  video: HTMLVideoElement,
  on: { ready: () => void; code: (code: string) => void; problem: (problem: CameraProblem) => void },
  kind: 'barcode' | 'qr' = 'barcode',
): () => void {
  let stopped = false;
  let stream: MediaStream | undefined;
  let timer: number | undefined;

  const stop = () => {
    stopped = true;
    window.clearTimeout(timer);
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
    video.srcObject = null;
  };

  const start = async () => {
    if (!window.isSecureContext) return on.problem('https');
    if (!navigator.mediaDevices?.getUserMedia) return on.problem('none');
    const library = Promise.all([import('@zxing/browser'), import('@zxing/library')]);
    library.catch(() => undefined); // reported below, after the camera has been asked for
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (stopped) return stop();
    video.srcObject = stream;
    await video.play();
    const [{ BrowserMultiFormatOneDReader, BrowserQRCodeReader }, { BarcodeFormat, DecodeHintType }] = await library;
    if (stopped) return undefined;
    on.ready();

    const reader = kind === 'qr' ? new BrowserQRCodeReader() : new BrowserMultiFormatOneDReader(
      new Map<number, unknown>([
        [
          DecodeHintType.POSSIBLE_FORMATS,
          [
            BarcodeFormat.EAN_13,
            BarcodeFormat.EAN_8,
            BarcodeFormat.UPC_A,
            BarcodeFormat.CODE_128,
          ],
        ],
        [DecodeHintType.TRY_HARDER, true],
      ]),
    );
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let previous = '';

    const look = () => {
      if (stopped) return;
      if (context && video.videoWidth > 0) {
        const scale = Math.min(1, MAX_SCAN_WIDTH / video.videoWidth);
        const width = Math.round(video.videoWidth * scale);
        const height = Math.round(video.videoHeight * scale);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        context.drawImage(video, 0, 0, width, height);
        let code: string | null = null;
        try {
          code = reader.decodeFromCanvas(canvas).getText();
        } catch {
          // Nothing else in this frame
          if (kind === 'barcode') code = findUpcE(context, width, height);
        }
        // A blurry barcode can be misread, so the same number has to be seen twice. A QR code checks itself.
        if (code && (kind === 'qr' || code === previous)) {
          stop();
          on.code(code);
          return;
        }
        previous = code ?? previous;
      }
      timer = window.setTimeout(look, SCAN_EVERY_MS);
    };
    look();
    return undefined;
  };

  start().catch((err) => {
    if (stopped) return;
    stop();
    on.problem(cameraProblem(err));
  });
  return stop;
}
