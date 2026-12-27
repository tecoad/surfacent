// The bend: what surfacent/material draws for a sheet whose material bends what
// shows through its edge. Everything else about the sheet stays what the
// attributes give it (material.test.ts), so this measures the pixels on the
// screen: what's on the sheet keeps its contrast over anything, the edge bends
// what's behind it, the picture follows the page, and the page is otherwise as
// it was.
//
// `ice` is the fixture's material that bends (material-ice-bend: 1).

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { theEngine } from "../../../material/src/engine.ts";
import { addStyle, configure, contrast, css, dim, emulate, mount, readColor, resetPage, SETTINGS, settle } from "./helpers.ts";
import "./fixtures/main.css";

const DRAWN = "data-surfacent-drawn";
const isDrawn = (element: Element) => element.hasAttribute(DRAWN);

/** Everything that changed so far, on the screen. */
async function drawn(): Promise<void> {
  settle();
  await theEngine().drawn();
  await theEngine().drawn();
}

type Rgb = [number, number, number];

/** What the screen shows of an element, as pixels from its corner. */
async function pixelsOf(element: Element): Promise<{ width: number; height: number; at: (x: number, y: number) => Rgb; all: (margin: number) => Rgb[] }> {
  await drawn();
  const png = await page.elementLocator(element).screenshot({ save: false, base64: true } as never);
  const text = typeof png === "string" ? png : (png as { base64: string }).base64;
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${text}`)).blob());
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d", { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  const at = (x: number, y: number): Rgb => {
    const index = 4 * (Math.round(y) * width + Math.round(x));
    return [data[index]!, data[index + 1]!, data[index + 2]!];
  };
  const all = (margin: number) => {
    const list: Rgb[] = [];
    for (let y = margin; y < height - margin; y++) for (let x = margin; x < width - margin; x++) list.push(at(x, y));
    return list;
  };
  return { width, height, at, all };
}

const linear = (value: number) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
/** The darkest and the lightest of some pixels. */
function extremes(pixels: readonly Rgb[]): [Rgb, Rgb] {
  let [dark, light] = [pixels[0]!, pixels[0]!];
  for (const pixel of pixels) {
    if (luminance(pixel) < luminance(dark)) dark = pixel;
    if (luminance(pixel) > luminance(light)) light = pixel;
  }
  return [dark, light];
}
const read = (pixel: Rgb) => readColor(`rgb(${pixel.join(", ")})`);

const ICE = 'data-material="ice" class="h-24"';

beforeAll(() => void theEngine());
afterAll(resetPage);

describe("What's drawn", () => {
  test("the sheets whose material bends, and every other one stays with its CSS", async () => {
    const $ = mount(`
      <div id="ice" data-surface="raised" ${ICE}>Ice</div>
      <div id="flat" data-surface="flat" ${ICE}>Flat, nothing to bend yet</div>
      <div id="glass" data-surface="raised" data-material="glass" class="h-24">Glass, unbent</div>
      <div id="solid" data-surface="raised" class="h-24">Solid</div>
      <input id="field" data-surface="sunken" data-material="ice">
      <div id="menu" data-surface="raised" data-material="ice" class="h-24 overflow-y-auto">Scrolls</div>
      <button id="button" data-surface="raised hover:up" ${ICE}>A button</button>`);
    await drawn();
    const seen = ["ice", "flat", "glass", "solid", "field", "menu", "button"].filter((id) => isDrawn($(id)));
    expect.soft(seen).toEqual(["ice", "flat", "button"]);
    // Its CSS leaves the fill and the filter to the picture, which has both.
    expect.soft(getComputedStyle($("ice"), "::before").backdropFilter).toBe("none");
    expect.soft(readColor(getComputedStyle($("ice"), "::before").backgroundColor).alpha).toBe(0);
    expect.soft(getComputedStyle($("glass"), "::before").backdropFilter).toBe("blur(24px) saturate(1.6)");
  });

  test("text on it keeps its contrast over anything, pixel by pixel", async () => {
    const inks = `<b class="ink" data-floor="4.5">Text</b> <i class="ink" data-floor="3" data-text="muted">muted</i> <i class="ink" data-floor="2" data-text="faint">faint</i> <i class="ink" data-floor="4.5" data-color="red">red</i>`;
    const $ = mount(`<div id="behind" style="padding: 24px"><div id="sheet" data-surface="raised" data-corner="1" ${ICE}>${inks}</div></div>`);
    addStyle(".ink { visibility: hidden }");
    const behinds = ["#000", "#fff", "repeating-linear-gradient(100deg, #fff 0 14px, #000 14px 28px)", "repeating-linear-gradient(60deg, #ff0 0 30px, #00f 30px 60px, #0f0 60px 90px, #f0f 90px 120px)"];
    const failures: string[] = [];
    for (const behind of behinds) {
      $("behind").style.background = behind;
      for (const dimmer of [0, 30, 50, 70, 100]) {
        dim(dimmer);
        // Inside the edge, where things are read.
        const [dark, light] = extremes((await pixelsOf($("sheet"))).all(12));
        for (const ink of $("sheet").querySelectorAll<HTMLElement>(".ink")) {
          const color = readColor(css(ink, "color"));
          const ratio = Math.min(contrast(color, read(dark)), contrast(color, read(light)));
          if (ratio < Number(ink.dataset.floor)) failures.push(`${ink.textContent} over ${behind} at ${dimmer}: ${ratio.toFixed(2)}:1`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  test("the edge bends what's behind it: out on a raised sheet, whose edge shows what's further in, in on a sunken one, whose edge shows what's around it, not at all on a flat one", async () => {
    dim(100);
    const behind = (id: string, position: string, bar: string) =>
      `<div style="position: relative; width: 300px; padding: 40px; background: #fff"><div style="position: absolute; top: 0; bottom: 0; width: 12px; background: #000; ${bar}"></div><div id="${id}" data-surface="${position}" ${ICE}></div></div>`;
    // A bar 24px inside the left edge, and one 8px outside it.
    const inside = "left: 64px";
    const outside = "left: 20px";
    const $ = mount(behind("raised", "raised", inside) + behind("flat-in", "flat", inside) + behind("sunken", "sunken-3", outside) + behind("flat-out", "flat", outside));
    // The darkest tone along a row through the middle, in the 8 pixels inside the edge's line.
    const darkest = async (id: string) => {
      const pixels = await pixelsOf($(id));
      return Math.min(...Array.from({ length: 8 }, (_, x) => luminance(pixels.at(x + 2, pixels.height / 2))));
    };
    expect.soft(await darkest("flat-in"), "flat: the bar inside is further in").toBeGreaterThan(0.85);
    expect.soft(await darkest("raised"), "raised: it shows at the edge").toBeLessThan(0.75);
    expect.soft(await darkest("flat-out"), "flat: the bar outside doesn't show in it").toBeGreaterThan(0.85);
    expect.soft(await darkest("sunken"), "sunken: it does").toBeLessThan(0.75);
  });
});

describe("It follows the page", () => {
  const RED = "#f00";
  const BLUE = "#00f";
  /** Which of red and blue shows through the middle of a sheet. */
  const through = async (element: Element) => {
    const pixels = await pixelsOf(element);
    const [r, , b] = pixels.at(pixels.width / 2, pixels.height / 2);
    return r > b ? "red" : "blue";
  };

  test("what scrolls under it, what moves, what changes color and what an image loads", async () => {
    dim(100);
    const bands = `<div style="height: 400px; background: ${RED}"></div><div style="height: 3000px; background: ${BLUE}"></div>`;
    const $ = mount(`${bands}<header id="bar" data-surface="raised" class="fixed inset-x-10 top-10 h-24" data-material="ice"></header>
      <div id="box" class="fixed bottom-10 left-10 w-80 p-6"><div id="card" data-surface="raised" ${ICE}></div></div>`);
    expect.soft(await through($("bar")), "at the top").toBe("red");
    scrollTo(0, 1000);
    expect.soft(await through($("bar")), "scrolled").toBe("blue");
    scrollTo(0, 0);
    expect.soft(await through($("bar")), "and back").toBe("red");
    $("bar").style.top = "500px";
    expect.soft(await through($("bar")), "moved over the blue").toBe("blue");
    $("box").style.background = RED;
    expect.soft(await through($("card")), "what's behind changes color").toBe("red");
    const picture = new OffscreenCanvas(8, 8);
    const context = picture.getContext("2d")!;
    context.fillStyle = BLUE;
    context.fillRect(0, 0, 8, 8);
    const url = URL.createObjectURL(await picture.convertToBlob());
    $("box").style.background = `url(${url})`;
    await expect.poll(() => through($("card")), { message: "an image" }).toBe("blue");
    scrollTo(0, 0);
  });

  test("one sheet shows another behind it, bent, and one that only CSS draws", async () => {
    dim(100);
    const $ = mount(`<div style="padding: 24px; background: ${RED}">
      <div id="under" data-surface="raised" data-material="ice" class="h-40 p-8"><div id="over" data-surface="raised" ${ICE}></div></div>
      <div id="css" data-surface="raised" data-material="glass" class="h-40 p-8"><div id="on-css" data-surface="raised" ${ICE}></div></div></div>`);
    expect.soft(await through($("over")), "through both").toBe("red");
    expect.soft(await through($("on-css")), "through the CSS's").toBe("red");
    // A sheet takes from what's behind it, so two of them take more.
    const [one, two] = [await pixelsOf($("under")), await pixelsOf($("over"))];
    expect.soft(luminance(two.at(two.width / 2, two.height / 2)), "lighter than one").toBeGreaterThan(luminance(one.at(12, one.height / 2)));
  });

  test("a sheet that eases to another material is drawn on the way, and given back to its CSS once it's solid", async () => {
    dim(100);
    const $ = mount(`<div id="bar" data-surface="raised" data-material="data-scrolled:ice" class="h-24">Bar</div>`);
    await drawn();
    expect.soft(isDrawn($("bar")), "solid").toBe(false);
    $("bar").setAttribute("data-scrolled", "");
    await expect.poll(() => isDrawn($("bar")), { message: "it turned to ice" }).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, SETTINGS.motionMs + 100));
    await drawn();
    expect.soft(isDrawn($("bar")), "and stays").toBe(true);
    $("bar").removeAttribute("data-scrolled");
    await expect.poll(() => isDrawn($("bar")), { message: "solid again" }).toBe(false);
    expect.soft(css($("bar"), "--_material-edge")).toBe("0");
  });

  test("the setting, a page that doesn't paint, less transparency and forced colors give it back to its CSS", async () => {
    dim(100);
    const $ = mount(`<div id="ice" data-surface="raised" ${ICE}>Ice</div>`);
    const back = async (why: string, on: () => Promise<void> | void, off: () => Promise<void> | void) => {
      await drawn();
      expect.soft(isDrawn($("ice")), `before: ${why}`).toBe(true);
      await on();
      await expect.poll(() => isDrawn($("ice")), { message: why }).toBe(false);
      await off();
      await expect.poll(() => isDrawn($("ice")), { message: `${why}, over` }).toBe(true);
    };
    const unset = (name: string) => () => void document.documentElement.style.removeProperty(name);
    await back("no bend", () => configure("--config-material-ice-bend", "0"), unset("--config-material-ice-bend"));
    await back("no clarity", () => configure("--config-material-clarity", "0"), unset("--config-material-clarity"));
    await back("no paint", () => configure("--config-paint", "0"), unset("--config-paint"));
    await back("less transparency", () => emulate({ reducedTransparency: "reduce" }), () => emulate({}));
    await back("forced colors", () => emulate({ forcedColors: "active" }), () => emulate({}));
  });
});

describe("The page is as it was", () => {
  test("the app finds its own children, first ones first, in every element", async () => {
    const tags = ["div", "section", "header", "li", "a", "button", "label"];
    const $ = mount(tags.map((tag) => `<${tag} id="${tag}" data-surface="raised" data-material="ice" class="block h-24"><b class="inner">One</b><b class="inner">Two</b></${tag}>`).join(""));
    addStyle(".inner:first-child { font-size: 31px }");
    await drawn();
    for (const tag of tags) expect.soft(isDrawn($(tag)), tag).toBe(true);
    // Where the element takes a shadow root, nothing in it changed: the rest have one child more, before theirs.
    for (const tag of ["div", "section", "header"]) {
      expect.soft($(tag).innerHTML, tag).toBe('<b class="inner">One</b><b class="inner">Two</b>');
      expect.soft(css($(tag).children[0]!, "font-size"), `${tag}: its first child`).toBe("31px");
    }
    for (const tag of ["li", "a", "button", "label"]) expect.soft($(tag).children.length, tag).toBe(3);
  });

  test("text that React sets anew takes the picture out of a button, which gets it back", async () => {
    dim(100);
    const $ = mount(`<button id="button" data-surface="raised" ${ICE}>Buy</button>`);
    await drawn();
    $("button").textContent = "Bought";
    await drawn();
    expect.soft($("button").querySelector("surfacent-sheet canvas"), "its picture").not.toBeNull();
    expect.soft($("button").textContent).toBe("Bought");
    expect.soft(isDrawn($("button"))).toBe(true);
  });

  test("a sheet that no longer bends leaves nothing behind", async () => {
    const $ = mount(`<button id="button" data-surface="raised" ${ICE}>Buy</button><div id="div" data-surface="raised" ${ICE}>Buy</div>`);
    await drawn();
    for (const id of ["button", "div"]) $(id).setAttribute("data-material", "solid");
    for (const id of ["button", "div"]) await expect.poll(() => isDrawn($(id)), { message: id }).toBe(false);
    expect.soft($("button").innerHTML).toBe("Buy");
    expect.soft($("div").innerHTML).toBe("Buy");
  });

  test("on paper its CSS draws it", async () => {
    dim(100);
    const $ = mount(`<div id="ice" data-surface="raised" ${ICE}>Ice</div>`);
    await drawn();
    await emulate({ media: "print" });
    expect.soft(readColor(getComputedStyle($("ice"), "::before").backgroundColor).alpha, "its fill").toBeGreaterThan(0.2);
  });
});
