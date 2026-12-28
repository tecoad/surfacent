// Glass and liquid as surfacent/material draws them, since their edge bends
// what shows through it. What the CSS says of a sheet is measured apart
// (material.test.ts), so this measures the pixels on the screen: what's on the
// sheet keeps its contrast over anything, its edge bends what's behind it and
// is lit as Apple's is, glass is frosted and liquid clear, a move shows, the
// picture follows the page, and the page is otherwise as it was.
//
// `fog` is the fixture's material that doesn't bend, which its CSS draws.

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

interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly at: (x: number, y: number) => Rgb;
  readonly all: (margin: number) => Rgb[];
}

/** What the screen shows of an element once everything landed, as pixels from its corner. */
async function pixelsOf(element: Element): Promise<Pixels> {
  await drawn();
  return shot(element);
}

/** The same, as it is now. */
async function shot(element: Element): Promise<Pixels> {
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

const LIQUID = 'data-material="liquid" class="h-24"';

beforeAll(() => void theEngine());
afterAll(resetPage);

describe("What's drawn", () => {
  test("the sheets whose material bends, and every other one stays with its CSS", async () => {
    const $ = mount(`
      <div id="liquid" data-surface="raised" ${LIQUID}>Liquid</div>
      <div id="flat" data-surface="flat" ${LIQUID}>Flat, nothing to bend yet</div>
      <div id="fog" data-surface="raised" data-material="fog" class="h-24">Fog, unbent</div>
      <div id="solid" data-surface="raised" class="h-24">Solid</div>
      <input id="field" data-surface="sunken" data-material="liquid">
      <div id="menu" data-surface="raised" data-material="liquid" class="h-24 overflow-y-auto">Scrolls</div>
      <button id="button" data-surface="raised hover:up" ${LIQUID}>A button</button>`);
    await drawn();
    const seen = ["liquid", "flat", "fog", "solid", "field", "menu", "button"].filter((id) => isDrawn($(id)));
    expect.soft(seen).toEqual(["liquid", "flat", "button"]);
    // Its CSS leaves the fill and the filter to the picture, which has both.
    expect.soft(getComputedStyle($("liquid"), "::before").backdropFilter).toBe("none");
    expect.soft(readColor(getComputedStyle($("liquid"), "::before").backgroundColor).alpha).toBe(0);
    expect.soft(getComputedStyle($("fog"), "::before").backdropFilter).toBe("blur(60px) saturate(1.6)");
  });

  test.for(["glass", "liquid"])("text on %s keeps its contrast over anything, pixel by pixel", async (material) => {
    const inks = `<b class="ink" data-floor="3">Text</b> <i class="ink" data-floor="2.25" data-text="muted">muted</i> <i class="ink" data-floor="1.75" data-text="faint">faint</i> <i class="ink" data-floor="3" data-color="red">red</i>`;
    const $ = mount(`<div id="behind" style="padding: 24px"><div id="sheet" data-surface="raised" data-corner="1" data-material="${material}" class="h-24">${inks}</div></div>`);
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
      `<div style="position: relative; width: 300px; padding: 40px; background: #fff"><div style="position: absolute; top: 0; bottom: 0; width: 12px; background: #000; ${bar}"></div><div id="${id}" data-surface="${position}" ${LIQUID}></div></div>`;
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

const PAD = 20;
/** A sheet over `behind`, with room around it. */
const over = (behind: string, material: string, surface = "raised") =>
  `<div id="behind" style="padding: ${PAD}px; width: 300px; background: ${behind}"><div id="sheet" data-surface="${surface}" data-corner="1" data-material="${material}" class="h-24"></div></div>`;
const gray = (tone: number) => `rgb(${tone}, ${tone}, ${tone})`;

describe("Its edge", () => {
  test("is lit along the top and the bottom, with a dark line a pixel wide on the left and the right, wherever the page's light comes from", async () => {
    for (const [dimmer, tone] of [[100, 170], [0, 60]] as const) {
      for (const from of ["90deg", "180deg"]) {
        const $ = mount(over(gray(tone), "liquid"));
        // Only the line falls outside the sheet.
        configure("--config-surface-shadow", "0");
        configure("--config-surface-light", from);
        dim(dimmer);
        const { width, height, at } = await pixelsOf($("behind"));
        /** The page `out` pixels away from the middle of a side, or in the sheet where that's negative. */
        const tones = (out: number) => {
          const far = PAD - out;
          return { left: at(far, height / 2)[1], right: at(width - 1 - far, height / 2)[1], top: at(width / 2, far)[1], bottom: at(width / 2, height - 1 - far)[1] };
        };
        const [line, past, edge, inside] = [tones(1), tones(2), tones(0), tones(-12)];
        for (const side of ["left", "right", "top", "bottom"] as const) {
          const where = `${side}, light from ${from}, dimmer ${dimmer}`;
          expect.soft(Math.abs(past[side] - tone), `${where}: a pixel wide`).toBeLessThan(3);
          if (side === "left" || side === "right") expect.soft(line[side], `${where}: the line`).toBeLessThan(0.8 * tone);
          else {
            expect.soft(Math.abs(line[side] - tone), `${where}: no line`).toBeLessThan(3);
            expect.soft(edge[side], `${where}: lit`).toBeGreaterThan(Math.min(254, inside[side] + 20));
          }
        }
      }
    }
  });
});

describe("Its material", () => {
  /** How far apart the tones in the middle of a sheet are. */
  const spread = async (sheet: Element) => {
    const { width, height, at } = await pixelsOf(sheet);
    const tones = Array.from({ length: 60 }, (_, x) => at(width / 2 - 30 + x, height / 2)[1]);
    return Math.max(...tones) - Math.min(...tones);
  };

  test("liquid shows what's behind it nearly as sharp as it is, glass frosts it, and what's alike behind both comes out lighter than a solid surface on a dark page", async () => {
    const stripes = "repeating-linear-gradient(90deg, #999 0 6px, #ddd 6px 12px)";
    dim(100);
    const sharp = await spread(mount(over(stripes, "liquid"))("sheet"));
    const frosted = await spread(mount(over(stripes, "glass"))("sheet"));
    expect.soft(sharp, "liquid").toBeGreaterThan(40);
    expect.soft(frosted, "glass").toBeLessThan(sharp / 2);
    expect.soft(frosted, "glass lets it through").toBeGreaterThan(2);
    dim(0);
    const middle = async (material: string) => {
      const { width, height, at } = await pixelsOf(mount(over(gray(20), material))("sheet"));
      return at(width / 2, height / 2)[1];
    };
    const solid = await middle("solid");
    for (const material of ["glass", "liquid"]) expect.soft(await middle(material), `${material} on a dark page`).toBeGreaterThan(solid);
  });

  test("a hover brightens it and a press darkens it, over the same thing", async () => {
    for (const [dimmer, tone] of [[75, 150], [0, 30]] as const) {
      dim(dimmer);
      const tones: number[] = [];
      for (const move of ["down", "", "up"]) {
        const $ = mount(over(gray(tone), "liquid", `raised data-lifted:up/100 data-pushed:down/100`));
        if (move) $("sheet").setAttribute(move === "up" ? "data-lifted" : "data-pushed", "");
        const { width, height, at } = await pixelsOf($("sheet"));
        tones.push(at(width / 2, height / 2)[1]);
      }
      const [pressed, rest, hovered] = tones as [number, number, number];
      expect.soft(hovered, `hovered, dimmer ${dimmer}`).toBeGreaterThan(rest + 3);
      expect.soft(pressed, `pressed, dimmer ${dimmer}`).toBeLessThan(rest - 3);
    }
  });
});

describe("A page that changes sides", () => {
  test("takes glass along without a flash: its fill is on its way, and that's no move of the sheet's", async () => {
    for (const material of ["glass", "liquid"]) {
      dim(100);
      const $ = mount(`<div style="background: #1b2a5c; padding: 24px"><div id="sheet" data-surface="raised" data-corner="1" data-material="${material}" class="h-24"></div></div>`);
      const middle = ({ width, height, at }: Pixels) => Math.sqrt(luminance(at(width / 2, height / 2)));
      const before = middle(await pixelsOf($("sheet")));
      document.documentElement.style.setProperty("--config-surface-dimmer", "0");
      const running = document.getAnimations();
      expect.soft(running.length, "its fill eases").toBeGreaterThan(0);
      for (const animation of running) {
        animation.pause();
        animation.currentTime = 1;
      }
      await theEngine().drawn();
      await theEngine().drawn();
      expect.soft(middle(await shot($("sheet"))), `${material}, as it starts`).toBeLessThan(before + 0.05);
    }
  });
});

describe("Small glass", () => {
  /** Its ink, light or dark, once what's behind it is known: that comes from the GPU some frames later, many where a CPU draws, so it waits for the one it should be, and then a little more. */
  const inkOver = async (behind: string, sheet: Element, expected: "light" | "dark"): Promise<string> => {
    document.getElementById("behind")!.style.background = behind;
    const ink = () => (readColor(css(sheet, "color")).l > 0.6 ? "light" : "dark");
    const until = performance.now() + 5000;
    for (let same = 0; same < 6 && performance.now() < until; same = ink() === expected ? same + 1 : 0) {
      await drawn();
      await new Promise((done) => setTimeout(done, 30));
    }
    return ink();
  };
  const over = (sheet: string) => `<div id="behind" style="padding: 24px"><div id="sheet" ${sheet}>Text <span id="part" data-surface="flat">On it</span></div></div>`;
  const NAVY = "#1b2a5c";
  const MIDDLE = "#8a90b8";

  test("is light or dark as what's behind it, only where the page's side doesn't read well, and turns back later than it turned", async () => {
    for (const [material, dimmer, expected] of [
      ["liquid", 100, { "#fff": "dark", [MIDDLE]: "dark", [NAVY]: "light", "#666": "light", "#aaa": "dark", "#000": "light" }],
      ["glass", 100, { "#fff": "dark", [NAVY]: "dark", "#000": "light", "#333": "light", "#666": "dark" }],
      ["liquid", 0, { "#000": "light", [MIDDLE]: "light", "#ddd": "light", "#fff": "dark", "#ccc": "dark", "#999": "light" }],
      ["glass", 0, { "#000": "light", [MIDDLE]: "light", "#fff": "dark", "#999": "light" }],
    ] as const) {
      dim(dimmer);
      const $ = mount(over(`data-surface="raised" data-corner="1" data-material="${material}" class="h-12"`));
      const seen: Record<string, string> = {};
      for (const [behind, side] of Object.entries(expected)) seen[behind] = await inkOver(behind, $("sheet"), side);
      expect.soft(seen, `${material} at ${dimmer}`).toEqual(expected);
    }
  });

  test("keeps its side whatever a move does, what's on it is of that side too, and its text reads there", async () => {
    dim(100);
    const $ = mount(over(`data-surface="raised data-moving:up-3/100 data-pressed:down-3/100" data-corner="1" data-material="liquid" class="h-12"`));
    expect.soft(await inkOver("#000", $("sheet"), "light")).toBe("light");
    for (const state of ["data-moving", "data-pressed"]) {
      $("sheet").toggleAttribute(state, true);
      expect.soft(await inkOver("#000", $("sheet"), "light"), state).toBe("light");
      expect.soft(readColor(css($("part"), "color")).l, `${state}, a part of it`).toBeGreaterThan(0.6);
      $("sheet").toggleAttribute(state, false);
    }
    const ink = readColor(css($("sheet"), "color"));
    addStyle("#sheet, #part { -webkit-text-fill-color: transparent }");
    for (const pixel of extremes((await pixelsOf($("sheet"))).all(12))) expect.soft(contrast(ink, read(pixel))).toBeGreaterThan(3);
  });

  test("a large sheet, one of a color and one that only its CSS draws stay on the page's side", async () => {
    dim(100);
    for (const sheet of ['data-material="liquid" class="h-24"', 'data-material="liquid" data-color="red-tint" class="h-12"', 'data-material="fog" class="h-12"']) {
      const $ = mount(over(`data-surface="raised" data-corner="1" ${sheet}`));
      expect.soft(await inkOver("#000", $("sheet"), "dark"), sheet).toBe("dark");
    }
    const $ = mount(over('data-surface="raised" data-material="liquid" class="h-12"'));
    expect.soft(await inkOver("#000", $("sheet"), "light")).toBe("light");
    $("sheet").setAttribute("data-material", "solid");
    expect.soft(await inkOver("#000", $("sheet"), "dark"), "once it's solid").toBe("dark");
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
    const $ = mount(`${bands}<header id="bar" data-surface="raised" class="fixed inset-x-10 top-10 h-24" data-material="liquid"></header>
      <div id="box" class="fixed bottom-10 left-10 w-80 p-6"><div id="card" data-surface="raised" ${LIQUID}></div></div>`);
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

  test("what a field holds, and nothing that happens in the toolbar, which is over every sheet: a setting dragged there would have the page drawn again at every move", async () => {
    dim(100);
    const $ = mount(`<div id="box" class="p-6"><button id="card" data-surface="raised" data-material="liquid" class="h-24 w-full"></button></div><input id="field"><surfacent-toolbar id="toolbar"></surfacent-toolbar>`);
    const inside = $("toolbar").attachShadow({ mode: "open" }).appendChild(document.createElement("input"));
    const rules = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, rules];
    rules.replaceSync(`#box { background: ${RED}; }`);
    // Off its canvas, which a button has in it: a screenshot changes the page, and has it drawn.
    const shown = () => {
      const canvas = $("card").querySelector("canvas")!;
      const context = new OffscreenCanvas(1, 1).getContext("2d")!;
      context.drawImage(canvas, canvas.width / 2, canvas.height / 2, 1, 1, 0, 0, 1, 1);
      const [r, , b] = context.getImageData(0, 0, 1, 1).data;
      return r! > b! ? "red" : "blue";
    };
    await drawn();
    await new Promise((done) => setTimeout(done, 400));
    expect.soft(shown(), "at first").toBe("red");
    // A rule that changes tells no one, so only what's heard next has it drawn.
    rules.replaceSync(`#box { background: ${BLUE}; }`);
    const heard = async (field: Element, event: Event) => {
      field.dispatchEvent(event);
      await new Promise((done) => setTimeout(done, 400));
      return shown();
    };
    const input = () => new Event("input", { bubbles: true, composed: true });
    expect.soft(await heard(inside, input()), "the toolbar's slider").toBe("red");
    expect.soft(await heard(inside, new TransitionEvent("transitionrun", { bubbles: true, composed: true })), "its transition").toBe("red");
    expect.soft(await heard($("field"), input()), "the page's field").toBe("blue");
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== rules);
  });

  test("one sheet shows another behind it, bent, and one that only CSS draws", async () => {
    dim(100);
    const $ = mount(`<div style="padding: 24px; background: ${RED}">
      <div id="under" data-surface="raised" data-material="liquid" class="h-40 p-8"><div id="over" data-surface="raised" ${LIQUID}></div></div>
      <div id="css" data-surface="raised" data-material="fog" class="h-40 p-8"><div id="on-css" data-surface="raised" ${LIQUID}></div></div></div>`);
    expect.soft(await through($("over")), "through both").toBe("red");
    expect.soft(await through($("on-css")), "through the CSS's").toBe("red");
    // A sheet takes from what's behind it, so two of them take more.
    const [one, two] = [await pixelsOf($("under")), await pixelsOf($("over"))];
    expect.soft(luminance(two.at(two.width / 2, two.height / 2)), "lighter than one").toBeGreaterThan(luminance(one.at(12, one.height / 2)));
  });

  test("a sheet that eases to another material is drawn on the way, and given back to its CSS once it's solid", async () => {
    dim(100);
    const $ = mount(`<div id="bar" data-surface="raised" data-material="data-scrolled:liquid" class="h-24">Bar</div>`);
    await drawn();
    expect.soft(isDrawn($("bar")), "solid").toBe(false);
    $("bar").setAttribute("data-scrolled", "");
    await expect.poll(() => isDrawn($("bar")), { message: "it turned to liquid" }).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, SETTINGS.motionMs + 100));
    await drawn();
    expect.soft(isDrawn($("bar")), "and stays").toBe(true);
    $("bar").removeAttribute("data-scrolled");
    await expect.poll(() => isDrawn($("bar")), { message: "solid again" }).toBe(false);
    expect.soft(css($("bar"), "--_material-edge")).toBe("0");
  });

  test("the setting, a page that doesn't paint, less transparency and forced colors give it back to its CSS", async () => {
    dim(100);
    const $ = mount(`<div id="liquid" data-surface="raised" ${LIQUID}>Liquid</div>`);
    const back = async (why: string, on: () => Promise<void> | void, off: () => Promise<void> | void) => {
      await drawn();
      expect.soft(isDrawn($("liquid")), `before: ${why}`).toBe(true);
      await on();
      await expect.poll(() => isDrawn($("liquid")), { message: why }).toBe(false);
      await off();
      await expect.poll(() => isDrawn($("liquid")), { message: `${why}, over` }).toBe(true);
    };
    const unset = (name: string) => () => void document.documentElement.style.removeProperty(name);
    await back("no bend", () => configure("--config-material-liquid-bend", "0"), unset("--config-material-liquid-bend"));
    await back("no clarity", () => configure("--config-material-clarity", "0"), unset("--config-material-clarity"));
    await back("no paint", () => configure("--config-paint", "0"), unset("--config-paint"));
    await back("less transparency", () => emulate({ reducedTransparency: "reduce" }), () => emulate({}));
    await back("forced colors", () => emulate({ forcedColors: "active" }), () => emulate({}));
  });
});

describe("The page is as it was", () => {
  test("the app finds its own children, first ones first, in every element", async () => {
    const tags = ["div", "section", "header", "li", "a", "button", "label"];
    const $ = mount(tags.map((tag) => `<${tag} id="${tag}" data-surface="raised" data-material="liquid" class="block h-24"><b class="inner">One</b><b class="inner">Two</b></${tag}>`).join(""));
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
    const $ = mount(`<button id="button" data-surface="raised" ${LIQUID}>Buy</button>`);
    await drawn();
    $("button").textContent = "Bought";
    await drawn();
    expect.soft($("button").querySelector("surfacent-sheet canvas"), "its picture").not.toBeNull();
    expect.soft($("button").textContent).toBe("Bought");
    expect.soft(isDrawn($("button"))).toBe(true);
  });

  test("a sheet that no longer bends leaves nothing behind", async () => {
    const $ = mount(`<button id="button" data-surface="raised" ${LIQUID}>Buy</button><div id="div" data-surface="raised" ${LIQUID}>Buy</div>`);
    await drawn();
    for (const id of ["button", "div"]) $(id).setAttribute("data-material", "solid");
    for (const id of ["button", "div"]) await expect.poll(() => isDrawn($(id)), { message: id }).toBe(false);
    expect.soft($("button").innerHTML).toBe("Buy");
    expect.soft($("div").innerHTML).toBe("Buy");
  });

  test("on paper its CSS draws it", async () => {
    dim(100);
    const $ = mount(`<div id="liquid" data-surface="raised" ${LIQUID}>Liquid</div>`);
    await drawn();
    await emulate({ media: "print" });
    expect.soft(readColor(getComputedStyle($("liquid"), "::before").backgroundColor).alpha, "its fill").toBeGreaterThan(0.2);
  });
});
