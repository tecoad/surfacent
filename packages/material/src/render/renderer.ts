/**
 * Draws the sheets.
 *
 * It works like a browser's compositor. The page arrives as a list of layers
 * in paint order: tiles of drawn content, live images, and other sheets. For
 * each sheet the renderer puts together the part of the page behind it, blurs
 * that into a chain of ever softer levels, and runs the glass shader over it.
 * A sheet is drawn again only if something in that part, or the sheet itself,
 * is different from last time.
 *
 * It draws in the same task as the page's own changes, never in a worker: a
 * picture from a worker gets on screen when it likes, a frame before or after
 * the elements it belongs to.
 */

import { areaOf, densityOf, softestOf } from "../optics.ts";
import type { Box, Look } from "../optics.ts";
import { createTarget, deleteTarget, Program, TargetPool } from "./gl.ts";
import type { Target } from "./gl.ts";
import { spaceSize } from "./page.ts";
import type { Frame, Frost, Layer, Spaces } from "./page.ts";
import { blur, frost, glass, rectangle, tile } from "./shaders.ts";

interface Image {
  texture: WebGLTexture | null;
  version: number;
  width: number;
  height: number;
}

interface Drawing {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  /** What it was last drawn from. */
  signature: number[];
  frame: Frame | null;
  /** Kept while other sheets lie over this one, and when one last did. */
  output: Target | null;
  outputUsed: number;
  version: number;
}

/** One image to draw behind a sheet, in viewport pixels. */
interface Piece {
  readonly texture: WebGLTexture | null;
  /** The part of the texture to draw. */
  readonly source: readonly number[];
  readonly box: Box;
  readonly clip: Box;
  readonly clipRadius: number;
  readonly opacity: number;
  /** It blurs what is drawn so far, in place of drawing something. */
  readonly frost?: Frost | undefined;
}

/** How light what's behind a sheet is, on its way back from the GPU. */
interface Reading {
  readonly id: number;
  /** The page around it was light (1) or dark (0) as it asked. */
  readonly page: number;
  readonly buffer: WebGLBuffer;
  readonly bytes: number;
  readonly done: WebGLSync;
}

/** Draws after which a picture of a sheet that nothing lies over any more is let go of. */
const keptFor = 240;

const intersect = (a: Box, b: Box): Box => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.min(a.x + a.width, b.x + b.width) - x,
    height: Math.min(a.y + a.height, b.y + b.height) - y,
  };
};
const isEmpty = (box: Box) => box.width <= 0 || box.height <= 0;

export class Renderer {
  readonly #canvas = new OffscreenCanvas(1, 1);
  readonly #gl: WebGL2RenderingContext;
  #tile!: Program;
  #blur!: Program;
  #frost!: Program;
  #glass!: Program;
  #pool!: TargetPool;
  readonly #images = new Map<number, Image>();
  readonly #drawings = new Map<number, Drawing>();
  #readings: Reading[] = [];
  readonly #changed: () => void;
  #layers: readonly Layer[] = [];
  #version = 0;
  #clock = 0;
  #compiled = false;
  /** The GPU went away, and may come back. */
  lost = false;

  /** `lost` is called when the GPU goes away, `restored` when all pictures have to be set again, `changed` to be drawn again. */
  constructor(on: { readonly lost: () => void; readonly restored: () => void; readonly changed: () => void }) {
    this.#changed = on.changed;
    this.#canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.lost = true;
      on.lost();
    });
    this.#canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.#start();
      on.restored();
    });
    const gl = this.#canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 isn't available in this browser");
    this.#gl = gl;
    this.#start();
  }

  #start(): void {
    const gl = this.#gl;
    this.#compiled = false;
    this.#images.clear();
    this.#readings = [];
    for (const drawing of this.#drawings.values()) {
      drawing.signature = [];
      drawing.output = null;
    }
    this.#tile = new Program(gl, rectangle, tile);
    this.#blur = new Program(gl, rectangle, blur);
    this.#frost = new Program(gl, rectangle, frost);
    this.#glass = new Program(gl, rectangle, glass);
    this.#pool = new TargetPool(gl);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
  }

  /** Whether the shaders are compiled. Until then the page goes on with its CSS. */
  get ready(): boolean {
    this.#compiled ||= [this.#tile, this.#blur, this.#frost, this.#glass].every((it) => it.ready);
    return this.#compiled && !this.lost;
  }

  add(id: number, canvas: HTMLCanvasElement): void {
    const drawing: Drawing = {
      canvas,
      context: canvas.getContext("2d")!,
      signature: [],
      frame: null,
      output: null,
      outputUsed: 0,
      version: 0,
    };
    canvas.addEventListener("contextrestored", () => {
      drawing.signature = [];
      this.#changed();
    });
    this.#drawings.set(id, drawing);
  }

  remove(id: number): void {
    const output = this.#drawings.get(id)?.output;
    if (output) deleteTarget(this.#gl, output);
    this.#drawings.delete(id);
  }

  /** Keeps what a canvas or video shows now, from its top left corner on. */
  setImage(id: number, source: OffscreenCanvas | HTMLCanvasElement | HTMLVideoElement, width: number, height: number): void {
    const gl = this.#gl;
    let image = this.#images.get(id);
    if (!image) {
      image = { texture: gl.createTexture(), version: 0, width: 0, height: 0 };
      gl.bindTexture(gl.TEXTURE_2D, image.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      this.#images.set(id, image);
    }
    gl.bindTexture(gl.TEXTURE_2D, image.texture);
    const { RGBA, UNSIGNED_BYTE } = gl;
    gl.texImage2D(gl.TEXTURE_2D, 0, RGBA, width, height, 0, RGBA, UNSIGNED_BYTE, source);
    image.width = width;
    image.height = height;
    image.version = ++this.#version;
  }

  dropImage(id: number): void {
    const image = this.#images.get(id);
    if (image) this.#gl.deleteTexture(image.texture);
    this.#images.delete(id);
  }

  /** Draws every sheet that changed. */
  draw(pixelRatio: number, spaces: Spaces, layers: readonly Layer[], frames: readonly Frame[]): void {
    this.#clock++;
    this.#layers = layers;
    for (const frame of frames) this.#drawings.get(frame.id)!.frame = frame;
    const drawn: { drawing: Drawing; row: number; width: number; height: number }[] = [];
    let row = 0;
    const present = () => {
      if (drawn.length === 0) return;
      // Chrome draws nothing straight from this canvas once the GPU has been away.
      const bitmap = this.#canvas.transferToImageBitmap();
      for (const { drawing, row: from, width, height } of drawn) {
        const { canvas, context } = drawing;
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        context.globalCompositeOperation = "copy";
        context.drawImage(bitmap, 0, from, width, height, 0, 0, width, height);
      }
      bitmap.close();
      drawn.length = 0;
      row = 0;
    };

    for (const [index, layer] of layers.entries()) {
      if (layer.kind !== "sheet") continue;
      const drawing = this.#drawings.get(layer.sheet);
      const frame = drawing?.frame;
      if (!frame) continue;
      const area = areaOf(frame, pixelRatio);
      const signature: number[] = [pixelRatio];
      const pieces = this.#pieces(index, spaces, area, signature, pixelRatio);
      sign(frame, signature);
      if (same(signature, drawing.signature)) continue;
      drawing.signature = signature;

      const width = Math.round(frame.width * pixelRatio);
      const height = Math.round(frame.height * pixelRatio);
      // Every sheet of the frame shares one canvas, stacked, so it is handed over once.
      if (row > 0 && row + height > Math.max(this.#canvas.height, 2048)) present();
      const tall = row + height;
      if (this.#canvas.width < width || this.#canvas.height < tall) {
        present();
        this.#canvas.width = Math.max(this.#canvas.width, width);
        // Tall enough for the next frame to be handed over at once.
        this.#canvas.height = Math.max(Math.min(2 * this.#canvas.height, 2048), tall);
      }
      this.#sheet(drawing, frame, pieces, area, pixelRatio, row);
      drawn.push({ drawing, row, width, height });
      row += height;
    }
    present();
    this.#pool.sweep();
    for (const drawing of this.#drawings.values())
      if (drawing.output && this.#clock - drawing.outputUsed > keptFor) {
        deleteTarget(this.#gl, drawing.output);
        drawing.output = null;
      }
  }

  /** What the page shows in `area` (viewport pixels) under a layer, back to front. */
  #pieces(index: number, spaces: Spaces, area: Box, signature: number[], pixelRatio: number): Piece[] {
    const place = (space: number, { x, y, width, height }: Box): Box => {
      const [left, top, scaleX, scaleY] = spaces.subarray(space * spaceSize);
      return { x: left + x * scaleX, y: top + y * scaleY, width: width * scaleX, height: height * scaleY };
    };
    const pieces: Piece[] = [];
    // Only what can be seen from this sheet counts, so one that moves along with the page isn't
    // drawn again.
    const signBox = (box: Box) => {
      signature.push(near(box.x - area.x), near(box.y - area.y), near(box.width), near(box.height));
    };
    const add = (piece: Piece, version: number) => {
      if (isEmpty(intersect(piece.box, piece.clip))) return;
      pieces.push(piece);
      signature.push(version, near(piece.opacity), near(piece.clipRadius));
      signBox(piece.box);
      if (piece.clip !== area) signBox(piece.clip);
    };
    const { density } = this.#layers[index] as Extract<Layer, { kind: "sheet" }>;
    for (const [below, layer] of this.#layers.slice(0, index).entries()) {
      if (layer.kind === "sheet") {
        const under = this.#drawings.get(layer.sheet);
        if (!under?.frame) continue;
        const { x, y, width, height, scaleX, scaleY } = under.frame;
        const box = { x, y, width: width * scaleX, height: height * scaleY };
        if (isEmpty(intersect(box, area))) continue;
        if (!under.output) this.#keep(under, below, spaces, pixelRatio);
        under.outputUsed = this.#clock;
        add({ texture: under.output!.texture, source: [0, 0, 1, 1], box, clip: area, clipRadius: 0, opacity: 1 }, under.version);
        continue;
      }
      const opacity = layer.opacity * spaces[layer.space * spaceSize + 4];
      let clip = area;
      let clipRadius = 0;
      for (const it of layer.clips) {
        const placed = place(it.space, it);
        const radius = it.radius * spaces[it.space * spaceSize + 2];
        if (radius > 0 && !contains(placed, clip, radius)) clipRadius = radius;
        clip = intersect(clip, placed);
      }
      if (isEmpty(clip) || opacity <= 0) continue;
      for (const placed of layer.images) {
        if (placed.density && placed.density !== density) continue;
        const box = place(layer.space, placed);
        if (layer.frost) {
          const radius = layer.frost.radius * spaces[layer.space * spaceSize + 2];
          signature.push(near(radius), ...layer.frost.color);
          add({ texture: null, source: [], box, clip, clipRadius, opacity, frost: { ...layer.frost, radius } }, 0);
          continue;
        }
        const image = this.#images.get(placed.id);
        if (!image) continue;
        const [u, v] = [placed.inset / image.width, placed.inset / image.height];
        add({ texture: image.texture, source: [u, v, 1 - 2 * u, 1 - 2 * v], box, clip, clipRadius, opacity }, image.version);
      }
    }
    return pieces;
  }

  /** A sheet that another lies over is drawn into a texture too, from now on. */
  #keep(drawing: Drawing, index: number, spaces: Spaces, pixelRatio: number): void {
    const frame = drawing.frame!;
    const width = Math.max(1, Math.round(frame.width * pixelRatio));
    const height = Math.max(1, Math.round(frame.height * pixelRatio));
    drawing.output = createTarget(this.#gl, width, height);
    const area = areaOf(frame, pixelRatio);
    const pieces = this.#pieces(index, spaces, area, [], pixelRatio);
    this.#sheet(drawing, frame, pieces, area, pixelRatio, -1);
  }

  /** Draws a sheet into the canvas at `row`, and into its own texture if it keeps one: only there when `row` is negative. */
  #sheet(drawing: Drawing, frame: Frame, pieces: readonly Piece[], area: Box, pixelRatio: number, row: number): void {
    const gl = this.#gl;
    const { look } = frame;
    const density = densityOf(look, pixelRatio);
    const softest = Math.max(softestOf(look), ...pieces.map(({ frost: it }) => (it ? 1.2 * it.radius : 0)));
    const levels = softest > 0 ? Math.max(2, Math.ceil(Math.log2(softest * density * 1.6)) + 1) : 1;
    // Sizes come in steps, so a sheet that grows a little keeps its texture.
    const step = Math.max(64, 2 ** (levels - 1));
    const width = Math.ceil((area.width * density) / step) * step;
    const height = Math.ceil((area.height * density) / step) * step;
    let behind = this.#pool.get(width, height, levels);

    gl.enable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, behind.framebuffers[0]);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const piece of pieces) {
      if (piece.frost) behind = this.#freeze(behind, piece, piece.frost, area, density);
      else {
        gl.bindTexture(gl.TEXTURE_2D, piece.texture);
        this.#tile.draw({
          uTarget: [width, height],
          uRect: [(piece.box.x - area.x) * density, (piece.box.y - area.y) * density, piece.box.width * density, piece.box.height * density],
          uSource: piece.source,
          ...clipIn(piece, area, density),
        });
      }
    }
    gl.disable(gl.BLEND);
    this.#soften(behind);

    const pixel = 1 / pixelRatio;
    const map = [
      (frame.scaleX * density) / width,
      (frame.scaleY * density) / height,
      ((frame.x + frame.originX * frame.scaleX - area.x) * density) / width,
      ((frame.y + frame.originY * frame.scaleY - area.y) * density) / height,
    ] as const;
    if (frame.asks !== undefined) this.#measure({ id: frame.id, page: frame.asks }, behind, look.shape, map);
    const uniforms = { ...uniformsOf(look), uPixel: pixel, uDensity: density * frame.scaleX, uMap: map };
    const outWidth = Math.round(frame.width * pixelRatio);
    const outHeight = Math.round(frame.height * pixelRatio);

    if (drawing.output) {
      if (drawing.output.width !== outWidth || drawing.output.height !== outHeight) {
        deleteTarget(gl, drawing.output);
        drawing.output = createTarget(gl, outWidth, outHeight);
      }
      gl.bindTexture(gl.TEXTURE_2D, behind.texture);
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawing.output.framebuffers[0]);
      gl.viewport(0, 0, outWidth, outHeight);
      this.#glass.draw({ ...uniforms, uTarget: [outWidth, outHeight], uRect: [0, 0, outWidth, outHeight], uFragment: [pixel, pixel, -frame.originX, -frame.originY] });
      drawing.version = ++this.#version;
    }
    if (row < 0) return;
    // The canvas counts rows from the bottom.
    const bottom = this.#canvas.height - row - outHeight;
    const target = { uTarget: [this.#canvas.width, this.#canvas.height], uRect: [0, bottom, outWidth, outHeight] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);
    if (drawing.output) {
      gl.bindTexture(gl.TEXTURE_2D, drawing.output.texture);
      this.#tile.draw({ ...target, uSource: [0, 1, 1, -1], uClip: [outWidth / 2, bottom + outHeight / 2, outWidth, outHeight], uClipRadius: 0, uOpacity: 1 });
    } else {
      gl.bindTexture(gl.TEXTURE_2D, behind.texture);
      this.#glass.draw({ ...uniforms, ...target, uFragment: [pixel, -pixel, -frame.originX, (bottom + outHeight) * pixel - frame.originY] });
    }
  }

  /** Asks how light what's right behind a sheet is, from its softest level. */
  #measure(asked: Pick<Reading, "id" | "page">, { framebuffers, width, height, levels }: Target, [centreX, centreY, halfX, halfY]: Look["shape"], [scaleX, scaleY, x, y]: readonly [number, number, number, number]): void {
    const gl = this.#gl;
    const level = levels - 1;
    const wide = width >> level || 1;
    const tall = height >> level || 1;
    const within = (value: number, size: number) => Math.min(size - 1, Math.max(0, Math.round(value * size)));
    const column = within(x + (centreX - halfX) * scaleX, wide);
    const row = within(y + (centreY - halfY) * scaleY, tall);
    const columns = Math.max(1, Math.min(wide, Math.round((x + (centreX + halfX) * scaleX) * wide)) - column);
    const rows = Math.max(1, Math.min(tall, Math.round((y + (centreY + halfY) * scaleY) * tall)) - row);
    const bytes = columns * rows * 4;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[level]!);
    gl.readPixels(column, row, columns, rows, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.#readings.push({ ...asked, buffer, bytes, done: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)! });
  }

  /** Whether an answer is still to come. */
  get measuring(): boolean {
    return this.#readings.length > 0;
  }

  /** How light what's behind the sheets that asked is, 0 to 1 in sRGB's encoding, as the answers come in. */
  *measured(): Generator<{ readonly id: number; readonly luma: number; readonly page: number }> {
    const gl = this.#gl;
    for (let next = this.#readings[0]; next; next = this.#readings[0]) {
      const { id, page, buffer, bytes, done } = next;
      if (gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED) return;
      this.#readings.shift();
      const pixels = new Uint8Array(bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteBuffer(buffer);
      gl.deleteSync(done);
      let sum = 0;
      let covered = 0;
      for (let index = 0; index < bytes; index += 4) {
        sum += 0.2126 * pixels[index]! + 0.7152 * pixels[index + 1]! + 0.0722 * pixels[index + 2]!;
        covered += pixels[index + 3]!;
      }
      if (covered > 0) yield { id, page, luma: sum / covered };
    }
  }

  /** Copies what's behind a sheet with the part under a frosted element blurred, and goes on in the copy. */
  #freeze(from: Target, piece: Piece, { radius, color }: Frost, area: Box, density: number): Target {
    const gl = this.#gl;
    const { width, height, levels } = from;
    gl.disable(gl.BLEND);
    this.#soften(from);
    const to = this.#pool.get(width, height, levels, from);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffers[0]);
    gl.viewport(0, 0, width, height);
    this.#frost.draw({ uTarget: [width, height], uRect: [0, 0, width, height], ...clipIn(piece, area, density), uBlur: radius * density, uColor: color });
    gl.enable(gl.BLEND);
    return to;
  }

  /**
   * Fills the levels of a texture, each the one above blurred. Drawn aside and copied in, because
   * some Android drivers refuse to draw into a texture they read from, whichever the level.
   */
  #soften({ texture, width: full, height: tall, levels }: Target): void {
    const gl = this.#gl;
    if (levels === 1) return;
    const aside = this.#pool.get(full >> 1 || 1, tall >> 1 || 1, 1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, aside.framebuffers[0]);
    for (let level = 1; level < levels; level++) {
      const width = full >> level || 1;
      const height = tall >> level || 1;
      gl.viewport(0, 0, width, height);
      this.#blur.draw({ uTarget: [width, height], uRect: [0, 0, width, height], uTexel: [1 / width, 1 / height], uLevel: level - 1 });
      gl.copyTexSubImage2D(gl.TEXTURE_2D, level, 0, 0, 0, 0, width, height);
    }
  }
}

/** A look's fields as the glass shader names them. */
const uniformsOf = (look: Look) => ({
  uShape: look.shape,
  uRadii: look.radii,
  uLean: look.lean,
  uInner: look.inner,
  uOuter: look.outer,
  uBlur: look.blur,
  uFrost: look.frost,
  uFace: look.face,
  uRange: look.range,
  uBleed: look.bleed,
  uFill: look.fill,
  uPromise: look.promise,
  uRim: look.rim,
  uLit: look.lit,
  uGlint: look.glint,
  uShown: look.shown,
});

/** Whether a rounded clip's corners all lie outside what is left to draw. */
const contains = (clip: Box, area: Box, radius: number): boolean =>
  clip.x + radius <= area.x &&
  clip.y + radius <= area.y &&
  clip.x + clip.width - radius >= area.x + area.width &&
  clip.y + clip.height - radius >= area.y + area.height;

/** What shows of a piece, in the pixels of a target that shows the page from `origin` on. */
const clipIn = ({ clip, clipRadius, opacity }: Piece, origin: Box, scale: number) => ({
  uClip: [
    (clip.x + clip.width / 2 - origin.x) * scale,
    (clip.y + clip.height / 2 - origin.y) * scale,
    (clip.width / 2) * scale,
    (clip.height / 2) * scale,
  ],
  uClipRadius: clipRadius * scale,
  uOpacity: opacity,
});

/** Differences too small to see don't count. */
const near = (value: number): number => Math.round(value * 64);

const sign = ({ look, ...frame }: Frame, signature: number[]): void => {
  signature.push(frame.scaleX, frame.scaleY, frame.width, frame.height, frame.originX, frame.originY);
  for (const value of Object.values(uniformsOf(look))) signature.push(...[value].flat());
};

const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((value, index) => value === b[index]);
