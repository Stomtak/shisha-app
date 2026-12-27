import * as ort from 'onnxruntime-web/wasm';
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import loaderUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import detectUrl from '../assets/ocr/detect.onnx?url';
import readUrl from '../assets/ocr/read.onnx?url';
import characters from '../assets/ocr/characters.json';
import { findTextBoxes, type TextBox } from './textBoxes';

/**
 * Text recognition with the PP-OCRv5 mobile models from PaddleOCR (Apache 2.0).
 * One finds the lines of text, the other reads them.
 */
export interface OcrRequest {
  photo: ImageBitmap;
  /** Longest side the photo is searched at */
  side?: number;
}
export type OcrReply =
  | { type: 'progress'; stage: 'loading' | 'reading'; done: number }
  | { type: 'lines'; lines: OcrLine[] }
  | { type: 'error'; message: string };
export interface OcrLine {
  text: string;
  score: number;
  box: TextBox;
}

const send = (reply: OcrReply) => self.postMessage(reply);
const absolute = (url: string) => new URL(url, self.location.href).href;

const LINE_HEIGHT = 48;
const MIN_LINE_SCORE = 0.5;

function pixels(canvas: OffscreenCanvas): ImageData {
  return canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
}

/** Channels one after another, in the order blue, green, red that the models learned from. */
function toTensor({ data, width, height }: ImageData, mean: number[], deviation: number[]): ort.Tensor {
  const size = width * height;
  const values = new Float32Array(size * 3);
  for (let channel = 0; channel < 3; channel += 1) {
    const source = 2 - channel;
    for (let i = 0; i < size; i += 1) {
      values[channel * size + i] = (data[i * 4 + source] / 255 - mean[channel]) / deviation[channel];
    }
  }
  return new ort.Tensor('float32', values, [1, 3, height, width]);
}

const run = async (session: ort.InferenceSession, input: ort.Tensor) => {
  const result = await session.run({ [session.inputNames[0]]: input });
  return result[session.outputNames[0]];
};

async function detect(session: ort.InferenceSession, photo: ImageBitmap, side: number) {
  const scale = Math.min(1.5, side / Math.max(photo.width, photo.height));
  const fit = (length: number) => Math.max(32, Math.round((length * scale) / 32) * 32);
  const canvas = new OffscreenCanvas(fit(photo.width), fit(photo.height));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const input = toTensor(pixels(canvas), [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
  const map = (await run(session, input)).data as Float32Array;
  const [sx, sy] = [photo.width / canvas.width, photo.height / canvas.height];
  return findTextBoxes(map, canvas.width, canvas.height).map(
    (b): TextBox => ({
      center: { x: b.center.x * sx, y: b.center.y * sy },
      width: b.width * sx,
      height: b.height * sy,
      angle: b.angle,
    }),
  );
}

async function readLine(session: ort.InferenceSession, photo: ImageBitmap, box: TextBox, turn = 0) {
  const width = Math.max(16, Math.min(1600, Math.round((LINE_HEIGHT * box.width) / box.height)));
  // The model learned from lines at least this long, so shorter ones get an empty end
  const canvas = new OffscreenCanvas(Math.max(320, width + 8), LINE_HEIGHT);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = 'rgb(127 127 127)';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.beginPath();
  context.rect(0, 0, width, LINE_HEIGHT);
  context.clip();
  context.imageSmoothingQuality = 'high';
  context.translate(width / 2, LINE_HEIGHT / 2);
  context.scale(width / box.width, LINE_HEIGHT / box.height);
  context.rotate(-box.angle + turn);
  context.drawImage(photo, -box.center.x, -box.center.y);

  const output = await run(session, toTensor(pixels(canvas), [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]));
  const [, steps, classes] = output.dims;
  const data = output.data as Float32Array;
  let [text, last, sum, count] = ['', 0, 0, 0];
  for (let t = 0; t < steps; t += 1) {
    let best = 0;
    for (let c = 1; c < classes; c += 1) {
      if (data[t * classes + c] > data[t * classes + best]) best = c;
    }
    // 0 means "nothing new here", the one after the last character is a space
    if (best !== 0 && best !== last) {
      text += characters[best - 1] ?? ' ';
      sum += data[t * classes + best];
      count += 1;
    }
    last = best;
  }
  return { text: text.trim(), score: count > 0 ? sum / count : 0 };
}

async function load(url: string): Promise<ort.InferenceSession> {
  const response = await fetch(absolute(url));
  if (!response.ok) throw new Error(`${response.status}`);
  return ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()), {
    executionProviders: ['wasm'],
  });
}

let sessions: Promise<[ort.InferenceSession, ort.InferenceSession]> | null = null;

self.onmessage = async ({ data }: MessageEvent<OcrRequest>) => {
  const { photo, side = 960 } = data;
  try {
    if (!sessions) {
      send({ type: 'progress', stage: 'loading', done: 0 });
      ort.env.wasm.numThreads = 1; // more need headers that many simple servers don't send
      ort.env.wasm.wasmPaths = { wasm: absolute(runtimeUrl), mjs: absolute(loaderUrl) };
      sessions = Promise.all([load(detectUrl), load(readUrl)]);
    }
    const [detector, reader] = await sessions;
    send({ type: 'progress', stage: 'reading', done: 0 });
    const boxes = await detect(detector, photo, side);
    const lines: OcrLine[] = [];
    for (const [i, box] of boxes.entries()) {
      let best = await readLine(reader, photo, box);
      // Sideways text could run either way
      if (Math.abs(box.angle) > Math.PI / 3) {
        const other = await readLine(reader, photo, box, Math.PI);
        if (other.score > best.score) best = other;
      }
      if (best.text && best.score >= MIN_LINE_SCORE) lines.push({ ...best, box });
      send({ type: 'progress', stage: 'reading', done: (i + 1) / boxes.length });
    }
    // Reading order, so that a name on two lines stays together
    lines.sort((a, b) => a.box.center.y - b.box.center.y || a.box.center.x - b.box.center.x);
    send({ type: 'lines', lines });
  } catch (err) {
    sessions = null;
    send({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  } finally {
    photo.close();
  }
};
