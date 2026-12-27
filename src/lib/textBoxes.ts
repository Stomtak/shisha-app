/** Turns the detector's "is there text here" map into tilted boxes, one per line of text. */

export interface Point {
  x: number;
  y: number;
}
export interface TextBox {
  center: Point;
  width: number;
  height: number;
  /** Direction of the text in radians, -90 to 90 degrees */
  angle: number;
}

const THRESHOLD = 0.3;
const MIN_SCORE = 0.55;
const MIN_SIDE = 3;
/** The model marks only the core of a line. This grows it back to the whole letters. */
const GROW = 1.6;

function convexHull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}

/** The smallest tilted rectangle around the points. */
export function smallestBox(points: Point[]): TextBox {
  const hull = convexHull(points);
  let best: TextBox | null = null;
  for (let i = 0; i < hull.length; i += 1) {
    const [a, b] = [hull[i], hull[(i + 1) % hull.length]];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    let [minU, maxU, minV, maxV] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of hull) {
      const u = p.x * cos + p.y * sin;
      const v = -p.x * sin + p.y * cos;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const [width, height] = [maxU - minU + 1, maxV - minV + 1];
    if (!best || width * height < best.width * best.height) {
      const [u, v] = [(minU + maxU) / 2, (minV + maxV) / 2];
      best = { center: { x: u * cos - v * sin, y: u * sin + v * cos }, width, height, angle };
    }
  }
  const box = best ?? { center: hull[0] ?? { x: 0, y: 0 }, width: 1, height: 1, angle: 0 };
  // Text runs along the longer side, from left to right
  let { width, height, angle } = box;
  if (height > width) {
    [width, height] = [height, width];
    angle += Math.PI / 2;
  }
  while (angle > Math.PI / 2 + 1e-9) angle -= Math.PI;
  while (angle <= -Math.PI / 2 + 1e-9) angle += Math.PI;
  return { center: box.center, width, height, angle };
}

export function findTextBoxes(map: Float32Array, width: number, height: number, limit = 60): TextBox[] {
  const seen = new Uint8Array(map.length);
  const queue = new Int32Array(map.length);
  const boxes: TextBox[] = [];
  for (let start = 0; start < map.length; start += 1) {
    if (seen[start] || map[start] < THRESHOLD) continue;
    let [head, tail, score] = [0, 1, 0];
    queue[0] = start;
    seen[start] = 1;
    const edge: Point[] = [];
    while (head < tail) {
      const at = queue[head];
      head += 1;
      score += map[at];
      const x = at % width;
      const y = (at - x) / width;
      let onEdge = false;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
            onEdge = true;
            continue;
          }
          const next = ny * width + nx;
          if (map[next] < THRESHOLD) onEdge = true;
          else if (!seen[next]) {
            seen[next] = 1;
            queue[tail] = next;
            tail += 1;
          }
        }
      }
      if (onEdge) edge.push({ x, y });
    }
    if (score / tail < MIN_SCORE) continue;
    const box = smallestBox(edge);
    if (Math.min(box.width, box.height) < MIN_SIDE) continue;
    const extra = ((box.width * box.height) / (2 * (box.width + box.height))) * GROW * 2;
    boxes.push({ ...box, width: box.width + extra, height: box.height + extra });
  }
  return boxes.sort((a, b) => b.height * b.width - a.height * a.width).slice(0, limit);
}
