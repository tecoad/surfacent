/**
 * Snow falling on knitwear, one stitch at a time, on a canvas over a colored
 * surface: the shade between the stitches, and the snow, are black and white
 * over it, so the wool's color is the surface's. Flakes are knit too: each is a
 * few stitches of the grid, and moves a whole stitch per step, the stitches it
 * leaves fading into the ones it takes. The nearer, the larger, the faster and
 * the fuller they are.
 */

/** A stitch's room, in CSS pixels. */
const STITCH = { width: 5.2, height: 4.5 };
/** Steps a second, each a stitch down for the nearest snow. */
const STEPS = 12;
/** How dark the wool is between its stitches and on them, and how white the snow. */
const SHADE = { between: 0.7, stitch: 0.45 };
const SNOW = 0.55;

/** Flakes, each as its lower right quarter from the middle out, mirrored both ways. */
const quarter = (...rows: string[]) => rows.map((row) => [...row].map((stitch) => stitch === "#"));
const CRYSTAL = quarter("#.####", ".#..#.", "#.##..", "#.##..", "##..#.", "#.....");
const STAR = quarter("##.#", "#.#.", ".#..", "#...");
const RING = quarter(".#", "#.");
const SPECK = quarter("#");

/** The snow by how far it is, nearest first: its flakes, the columns they fall in, the rows each has to itself, the steps it takes to fall a stitch, and how many of its stitches show. */
const LAYERS = [
  { flakes: [CRYSTAL, CRYSTAL, STAR], column: 17, row: 24, pace: 1, full: 1 },
  { flakes: [STAR, RING], column: 13, row: 17, pace: 2, full: 0.6 },
  { flakes: [RING, SPECK], column: 7, row: 10, pace: 3, full: 0.35 },
];
/** The share of the rows with a flake. */
const SNOWFALL = 0.55;
/** The order a flake's stitches go in as it gets further: a 4 × 4 ordered dither. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((order) => (order + 0.5) / 16);

/** A number from 0 to 1 for a place in a layer, always the same one. */
function chance(...place: number[]) {
  let hash = 2166136261;
  for (const part of place) hash = Math.imul(hash ^ (part + 0x9e37), 16777619) ^ (hash >>> 13);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

/** The stitches with snow at a step, by their index in a grid of `columns` × `rows`. */
function snowAt(step: number, columns: number, rows: number): Set<number> {
  const lit = new Set<number>();
  LAYERS.forEach(({ flakes, column, row, pace, full }, depth) => {
    for (let lane = 0; lane * column < columns; lane++) {
      // Each column of flakes starts where it does, and takes its step when it does.
      const fallen = Math.floor((step + Math.floor(chance(depth, lane, 1) * pace)) / pace) + Math.floor(chance(depth, lane, 2) * row);
      for (let slot = Math.floor(-fallen / row) - 1; slot * row + fallen < rows; slot++) {
        if (chance(depth, lane, slot, 3) > SNOWFALL) continue;
        const flake = flakes[Math.floor(chance(depth, lane, slot, 4) * flakes.length)]!;
        const reach = flake.length - 1;
        // It drifts a stitch aside and back every so often, each in its own time.
        const sway = [0, 1, 0, -1][Math.floor(fallen / 5 + chance(depth, lane, slot, 5) * 4) & 3]!;
        const x = lane * column + reach + Math.floor(chance(depth, lane, slot, 6) * (column - 2 * reach)) + sway;
        const y = slot * row + fallen + reach + Math.floor(chance(depth, lane, slot, 7) * (row - 2 * reach));
        for (let dy = -reach; dy <= reach; dy++) {
          for (let dx = -reach; dx <= reach; dx++) {
            const [atX, atY] = [x + dx, y + dy];
            if (atX < 0 || atX >= columns || atY < 0 || atY >= rows || !flake[Math.abs(dy)]![Math.abs(dx)]) continue;
            if (DITHER[(atY % 4) * 4 + (atX % 4)]! < full) lit.add(atY * columns + atX);
          }
        }
      }
    }
  });
  return lit;
}

/** A stitch: two strands of wool leaning on each other, a V, in the middle of its room. */
function stitch(context: OffscreenCanvasRenderingContext2D) {
  for (const side of [-1, 1]) {
    context.beginPath();
    context.ellipse(STITCH.width / 2 + side * 1.3, STITCH.height / 2, 0.95, 2.3, side * 0.26, 0, 2 * Math.PI);
    context.fill();
  }
}

/** A tile of one stitch at a scale, in whole pixels. */
function tile(scale: number, draw: (context: OffscreenCanvasRenderingContext2D) => void) {
  const canvas = new OffscreenCanvas(Math.round(STITCH.width * scale), Math.round(STITCH.height * scale));
  const context = canvas.getContext("2d")!;
  context.scale(canvas.width / STITCH.width, canvas.height / STITCH.height);
  draw(context);
  return canvas;
}

/** Knits on a canvas, as large as it's laid out and as fine as it shows, until the function it returns is called. It holds still for whoever asks for less motion, and off screen. */
export function knit(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let scale = 0;
  let wool: OffscreenCanvas;
  let snow: OffscreenCanvas;
  /** The step drawn, and the stitches whose snow stays through it, leaves and comes. */
  let drawn = { step: -1, columns: 0, rows: 0, stays: [] as number[], leaves: [] as number[], comes: [] as number[] };

  const draw = (now: number) => {
    const { clientWidth: width, clientHeight: height } = canvas;
    // Nothing to draw where it isn't laid out, or shown: the page's paint can be off.
    if (!width || !height || !canvas.checkVisibility({ opacityProperty: true })) return;
    // As many pixels as it takes on screen, with what the camera zooms in by.
    const shown = Math.min(5, (devicePixelRatio * canvas.getBoundingClientRect().width) / width);
    if (Math.abs(shown - scale) > 0.01) {
      scale = shown;
      wool = tile(scale, (on) => {
        on.fillStyle = `rgb(0 0 0 / ${SHADE.between})`;
        on.fillRect(0, 0, STITCH.width, STITCH.height);
        on.globalCompositeOperation = "destination-out";
        on.fillStyle = `rgb(0 0 0 / ${1 - SHADE.stitch / SHADE.between})`;
        stitch(on);
      });
      snow = tile(scale, (on) => {
        on.fillStyle = "white";
        stitch(on);
      });
    }
    const size = [Math.round(width * scale), Math.round(height * scale)] as const;
    if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;

    const time = still.matches ? 0 : (now / 1000) * STEPS;
    const step = Math.floor(time);
    const columns = Math.ceil(canvas.width / wool.width);
    const rows = Math.ceil(canvas.height / wool.height);
    if (drawn.step !== step || drawn.columns !== columns || drawn.rows !== rows) {
      const [here, next] = [snowAt(step, columns, rows), snowAt(step + 1, columns, rows)];
      drawn = { step, columns, rows, stays: [...here].filter((at) => next.has(at)), leaves: [...here].filter((at) => !next.has(at)), comes: [...next].filter((at) => !here.has(at)) };
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.globalAlpha = 1;
    context.fillStyle = context.createPattern(wool, "repeat")!;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const gone = time - step;
    for (const [stitches, share] of [[drawn.stays, 1], [drawn.leaves, 1 - gone], [drawn.comes, gone]] as const) {
      context.globalAlpha = SNOW * share;
      for (const at of stitches) context.drawImage(snow, (at % columns) * snow.width, Math.floor(at / columns) * snow.height);
    }
  };

  const run = (now: number) => {
    draw(now);
    frame = still.matches ? 0 : requestAnimationFrame(run);
  };
  let seen = false;
  // Off screen it's drawn once, so it's there when it's scrolled to.
  const restart = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(seen ? run : draw);
  };
  const visibility = new IntersectionObserver((entries) => {
    seen = entries.at(-1)!.isIntersecting;
    restart();
  });
  const sizes = new ResizeObserver(restart);
  visibility.observe(canvas);
  sizes.observe(canvas);
  still.addEventListener("change", restart);
  return () => {
    cancelAnimationFrame(frame);
    visibility.disconnect();
    sizes.disconnect();
    still.removeEventListener("change", restart);
  };
}
