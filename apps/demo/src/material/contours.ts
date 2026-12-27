/**
 * A chart of an island that isn't there: contour lines over a colored surface,
 * on a canvas. Like the demo's knit, the shades and the lines are black and
 * white over it, so its color is the surface's.
 */

/** Pixels between two samples of the terrain, which is smooth between them. */
const SAMPLE = 3;
/** How many heights the terrain has a line at, and every how many one is stronger. */
const LINES = 16;
const STRONG = 4;
const SHADE = 0.62;

/** A number from 0 to 1 for a point of a grid, always the same one. */
function chance(x: number, y: number) {
  const hash = Math.imul(Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263), 1274126177);
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32;
}

const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const mix = (a: number, b: number, share: number) => a + (b - a) * share;

/** Smooth noise, from 0 to 1. */
function noise(x: number, y: number) {
  const [left, top] = [Math.floor(x), Math.floor(y)];
  const [across, down] = [ease(x - left), ease(y - top)];
  return mix(mix(chance(left, top), chance(left + 1, top), across), mix(chance(left, top + 1), chance(left + 1, top + 1), across), down);
}

/** The terrain's height at a point of the page, from 0 to 1. */
const height = (x: number, y: number) => 0.68 * noise(x / 190 + 3.2, y / 150 + 7.7) + 0.24 * noise(x / 80 + 11, y / 70 + 5) + 0.08 * noise(x / 34, y / 34);

function draw(canvas: HTMLCanvasElement) {
  const { clientWidth: wide, clientHeight: tall } = canvas;
  if (!wide || !tall) return;
  const scale = Math.min(2, devicePixelRatio);
  const [width, rows] = [Math.round(wide * scale), Math.round(tall * scale)];
  canvas.width = width;
  canvas.height = rows;
  const across = Math.ceil(wide / SAMPLE) + 2;
  const samples = new Float32Array(across * (Math.ceil(tall / SAMPLE) + 2));
  for (let index = 0; index < samples.length; index++) samples[index] = height((index % across) * SAMPLE, Math.floor(index / across) * SAMPLE) * LINES;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(width, rows);
  for (let y = 0, at = 0; y < rows; y++) {
    const down = y / scale / SAMPLE;
    const row = Math.floor(down) * across;
    for (let x = 0; x < width; x++, at += 4) {
      const right = x / scale / SAMPLE;
      const corner = row + Math.floor(right);
      const [u, v] = [right % 1, down % 1];
      const [a, b, c, d] = [samples[corner]!, samples[corner + 1]!, samples[corner + across]!, samples[corner + across + 1]!];
      const here = mix(mix(a, b, u), mix(c, d, u), v);
      // How far the nearest line is, in pixels of the canvas: its height's, over how steep the ground is here.
      const steep = Math.hypot(mix(b - a, d - c, v), mix(c - a, d - b, u)) / SAMPLE / scale;
      const line = Math.round(here);
      const strong = line % STRONG === 0;
      const ink = Math.min(1, Math.max(0, (strong ? 1.1 : 0.8) * scale * 0.5 + 0.5 - Math.abs(here - line) / Math.max(steep, 1e-4))) * (strong ? 0.85 : 0.42);
      const shade = SHADE * (1 - Math.floor(here) / LINES);
      // White over black, as one color.
      const alpha = ink + shade * (1 - ink);
      const white = alpha > 0 ? (255 * ink) / alpha : 0;
      image.data[at] = image.data[at + 1] = image.data[at + 2] = white;
      image.data[at + 3] = 255 * alpha;
    }
  }
  context.putImageData(image, 0, 0);
}

/** Draws the chart on a canvas, as large as it's laid out, until the function it returns is called. */
export function chart(canvas: HTMLCanvasElement): () => void {
  const sizes = new ResizeObserver(() => draw(canvas));
  sizes.observe(canvas);
  return () => sizes.disconnect();
}
