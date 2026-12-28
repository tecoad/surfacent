// Material: what light does at a surface. Solid stops it, glass lets it
// through, and anything can be behind glass, so what sits on it is measured
// over the worst of it: black and white, whose luminance everything else is
// between, since the browser blends a fill with what's behind it channel by
// channel. Every ink keeps its floor there at any dimmer, at rest and on every
// frame of a change: over glass, two thirds of what it keeps on a solid fill.
// The level does the rest: the further a sheet is from what's
// behind it, the softer that looks, and its shadow falls where a solid
// surface's does, as dark as the sheet is opaque.

import { describe, expect, test } from "vitest";
import { defaultOf, getAspect } from "../../src/index.ts";
import { LIGHT_FILL_Y } from "../../src/theme.ts";
import { colorNow, composite, configure, contrast, css, dim, eachFrame, emulate, mount, number, readColor, sameColor, SETTINGS, settle, shadows } from "./helpers.ts";
import "./fixtures/main.css";

type Color = ReturnType<typeof colorNow>;

const BLACK = readColor("rgb(0, 0, 0)");
const WHITE = readColor("rgb(255, 255, 255)");

/** The layer a sheet paints itself on. */
const layer = (element: Element) => getComputedStyle(element, "::before");

/** What an element paints under its content now: a sheet's layer, or its own fill. */
function fillNow(element: Element): Color {
  const own = layer(element);
  return own.content === '""' ? readColor(own.backgroundColor) : colorNow(element, "background-color");
}

/** Whether an element is a sheet of its own, which anything can be behind. Without a position it paints nothing, and what's behind it is what it sits on, until it has all of one. */
const isSheet = (element: Element) => element.hasAttribute("data-material") && getComputedStyle(element).getPropertyValue("--_surface-position-now") === "1";

/** What shows behind what sits on an element, over the darkest and the lightest that could be behind the sheet it's on. */
function backdrops(element: Element): Color[] {
  const fill = fillNow(element);
  const behind = isSheet(element) ? [BLACK, WHITE] : fill.alpha >= 1 || !element.parentElement ? [BLACK] : backdrops(element.parentElement);
  return behind.map((color) => composite(fill, color));
}

/** Of each floor, what's kept where what's behind the sheet shows: 3:1 for text. */
const ON_GLASS = 3 / 4.5;

/** An ink on a sheet: what it paints, the least contrast it keeps on a solid fill, and the surface it's on. */
interface Ink {
  kind: string;
  name: string;
  floor: number;
  on: Element;
  read: () => Color;
}

const DIMMERS = [0, 10, 25, 40, 45, 50, 55, 60, 75, 90, 100];
const POSITIONS = ["flat", "raised", "raised-2", "raised-3", "sunken", "sunken-2"];
const COLORS = ["", ' data-color="accent"', ' data-color="yellow"', ' data-color="red-tint"'];

/** Text in its three inks, colored text, a mark, a placeholder and a focus ring. */
const INKS = `<b class="full">Text</b> <span class="muted" data-text="muted">muted</span> <span class="faint" data-text="faint">faint</span>
  <span class="red" data-color="red">red</span> <span class="tint" data-color="accent">accent</span> <svg width="8" height="8"><rect class="mark" width="8" height="8" data-color="green" fill="currentColor" /></svg>
  <input class="field" placeholder="Hint"> <button class="ring outline-2">Focus</button>`;

/** What sits on every sheet: nothing, and each kind of surface, a part of it or a piece of its own. */
const PARTS = ['data-surface="flat"', 'data-surface="sunken"', 'data-surface="raised"', 'data-surface="hover:up"', 'data-surface="flat" data-color="accent"', 'data-surface="raised" data-material="liquid"'];

/** The inks right on a surface. */
function inksOf(surface: Element, name: string): Ink[] {
  const ink = (kind: string, floor: number, property = "color", pseudo?: string): Ink => {
    const element = surface.querySelector(`:scope > .${kind}, :scope > svg > .${kind}`)!;
    return { kind, name: `${kind} on ${name}`, floor, on: surface, read: () => readColor(getComputedStyle(element, pseudo).getPropertyValue(property)) };
  };
  return [ink("full", 4.5), ink("muted", 3), ink("faint", 2), ink("red", 4.5), ink("tint", 4.5), ink("mark", 3, "fill"), ink("field", 2, "color", "::placeholder"), ink("ring", 3, "outline-color")];
}

/** Whether what's behind the sheet shows on a surface, or is about to, or did until now: its inks are then found for that. */
const onGlass = (element: Element, [black, white]: Color[]) => (white !== undefined && contrast(black!, white) > 1.001) || (document.getAnimations().length > 0 && Math.abs(Number(getComputedStyle(element).getPropertyValue("--_surface-switch")) - LIGHT_FILL_Y) > 0.01);

/** The worst contrast of each ink, over the darkest and the lightest that could be behind it, and by its floor there. */
function read(inks: Ink[], where: string, failures: string[], worst: Map<string, number>): void {
  const behind = new Map<Element, Color[]>();
  for (const { kind, name, floor: solid, on, read: paint } of inks) {
    if (!behind.has(on)) behind.set(on, backdrops(on));
    const color = paint();
    const backs = behind.get(on)!;
    const glass = onGlass(on, backs);
    const floor = glass ? solid * ON_GLASS : solid;
    const ratio = Math.min(...backs.map((back) => contrast(color, back)));
    const at = `${kind}${glass ? " on glass" : ""}`;
    worst.set(at, Math.min(worst.get(at) ?? Infinity, ratio));
    if (ratio < floor) failures.push(`${name}, ${where}: ${ratio.toFixed(3)}:1, under ${floor.toFixed(2)}:1`);
  }
}

/** Says how close to its floor each kind of ink came, and what fell under it. */
function report(title: string, count: number, failures: string[], worst: Map<string, number>): void {
  console.log(`${title}: ${count} inks, ${failures.length} under their floor; the lowest ${[...worst].map(([kind, ratio]) => `${kind} ${ratio.toFixed(2)}`).join(", ")}`);
  expect(failures.slice(0, 40)).toEqual([]);
}

describe("Legible over anything", () => {
  for (const material of ["glass", "liquid"]) {
    test(`every ink keeps its floor on ${material}, over black and over white, at any dimmer, position and color`, () => {
      const sheets = POSITIONS.flatMap((position) => COLORS.map((color) => `data-surface="${position}"${color}`));
      const $ = mount(
        sheets
          .map((sheet, index) => `<div id="s${index}" ${sheet} data-material="${material}">${INKS}${PARTS.map((part, at) => `<div id="s${index}-${at}" ${part}>${INKS}</div>`).join("")}</div>`)
          .join(""),
      );
      const inks = sheets.flatMap((sheet, index) => [
        ...inksOf($(`s${index}`), sheet),
        ...PARTS.flatMap((part, at) => inksOf($(`s${index}-${at}`), `${part} in ${sheet}`)),
      ]);
      const failures: string[] = [];
      const worst = new Map<string, number>();
      for (const dimmer of DIMMERS) {
        dim(dimmer);
        settle();
        read(inks, `dimmer ${dimmer}`, failures, worst);
      }
      report(material, inks.length * DIMMERS.length, failures, worst);
    });
  }

  test("and so does its text on every frame of a change: a move, a position, the material itself, and what sits on a sheet that moves", () => {
    const ghost = 'data-surface="data-moving:raised" data-material="liquid"';
    const changes = [
      'data-surface="raised data-moving:up-3" data-material="liquid"',
      'data-surface="raised data-moving:down-2/100" data-material="liquid"',
      'data-surface="flat data-moving:down-2/100" data-material="liquid"',
      'data-surface="flat data-moving:raised-3" data-material="liquid"',
      'data-surface="raised" data-material="data-moving:liquid"',
      'data-surface="sunken data-moving:up" data-material="glass data-moving:solid"',
      'data-surface="raised data-moving:sunken" data-material="liquid" data-color="teal-tint"',
      ghost,
    ];
    const ghostPart = 'data-surface="data-moving:up"';
    const parts = ['data-surface="flat"', 'data-surface="sunken data-moving:down"', 'data-surface="raised"', ghostPart];
    const $ = mount(
      changes
        .map((change, index) => `<div id="m${index}" ${change}>${INKS}${parts.map((part, at) => `<div id="m${index}-${at}" ${part}>${INKS}</div>`).join("")}</div>`)
        .join(""),
    );
    // A ring lands at once, and colored text and marks ease there once, so on
    // any surface they cross the ink switch, near the middle of the dimmer,
    // where a fill does. So does a ghost's text, on a surface that crosses it.
    const all = changes.flatMap((change, index) => [...inksOf($(`m${index}`), change), ...parts.flatMap((part, at) => inksOf($(`m${index}-${at}`), `${part} in ${change}`))]);
    const eased = all.filter((ink) => ink.kind !== "ring");
    // And as a sheet closes, a ghost that moves on it takes at once the ink for
    // where the sheet lands: short of its floor on that frame, not on the next.
    const closing = (ink: Ink) => ink.name.startsWith(`full on ${ghostPart}`) && ink.name.includes("data-moving:solid");
    const CLOSING_LEAST = 4.35;
    const text = eased.filter((ink) => ["full", "muted", "faint", "field"].includes(ink.kind) && !ink.name.includes(ghost) && !ink.name.includes(ghostPart));
    const failures: string[] = [];
    const worst = new Map<string, number>();
    let count = 0;
    for (const dimmer of [0, 30, 46, 50, 54, 70, 100]) {
      const inks = dimmer > 35 && dimmer < 65 ? text : eased;
      dim(dimmer);
      settle();
      for (const on of [true, false]) {
        for (const element of document.querySelectorAll('[data-surface*="data-moving:"], [data-material*="data-moving:"]')) element.toggleAttribute("data-moving", on);
        const running = document.getAnimations();
        for (let ms = 0; ms <= SETTINGS.motionMs; ms += 20) {
          for (const animation of running) animation.currentTime = ms;
          const where = `dimmer ${dimmer}, ${on ? "there" : "back"} at ${ms}ms`;
          const first = on && ms === 0;
          read(first ? inks.filter((ink) => !closing(ink)) : inks, where, failures, worst);
          if (first) read(inks.filter(closing).map((ink) => ({ ...ink, floor: CLOSING_LEAST })), where, failures, worst);
          count += inks.length;
        }
        settle();
      }
    }
    report("moving", count, failures, worst);
  });

  test("its fill covers as much as its text needs: the least on a light page, the most near the middle of the dimmer", () => {
    const $ = mount(`<div id="liquid" data-surface="raised" data-material="liquid" class="p-4">Liquid</div>`);
    const alphas = [0, 45, 100].map((dimmer) => {
      dim(dimmer);
      settle();
      return fillNow($("liquid")).alpha;
    });
    expect.soft(alphas[0], "on a dark page").toBeCloseTo(0.47, 1);
    expect.soft(alphas[1], "in the middle").toBeCloseTo(0.79, 1);
    expect.soft(alphas[2], "on a light page").toBeCloseTo(0.36, 1);
  });

  test("its ink stays on its own fill's side, whatever a move does and whatever could be behind it, and so does what's part of it", () => {
    const moves = ["up", "down", "up-3/100", "down-3/100"];
    const sheets = ["glass", "liquid"].flatMap((material) => POSITIONS.flatMap((position) => moves.map((move) => `data-surface="${position} data-moving:${move}" data-material="${material}"`)));
    const $ = mount(sheets.map((sheet, index) => `<div id="i${index}" ${sheet}>Text <div data-surface="flat">A line</div><div data-surface="data-moving:up">A ghost</div></div>`).join(""));
    /** Light (1) or dark (0): what the fill of a sheet reads as, and the ink of what sits there. */
    const fillSide = (element: Element) => Number(number(element, "--_surface-y-rest") > LIGHT_FILL_Y);
    const inkSide = (element: Element) => Number(contrast(readColor(css(element, "color")), WHITE) > contrast(readColor(css(element, "color")), BLACK));
    const wrong: string[] = [];
    for (let dimmer = 0; dimmer <= 100; dimmer += 5) {
      dim(dimmer);
      for (const moving of [false, true]) {
        for (const element of document.querySelectorAll('[data-surface*="data-moving:"]')) element.toggleAttribute("data-moving", moving);
        settle();
        for (const [index, sheet] of sheets.entries()) {
          const element = $(`i${index}`);
          for (const part of [element, ...element.children]) if (inkSide(part) !== fillSide(element)) wrong.push(`${sheet} at ${dimmer}${moving ? ", moving" : ""}: ${part.textContent}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("The level", () => {
  test("the further a sheet is from what's behind it, the softer that looks: its material's blur, and as much again for each level", () => {
    dim(100);
    const $ = mount(`
      <div id="flat" data-surface="flat" data-material="glass">Flat</div>
      <div id="sunken" data-surface="sunken" data-material="glass">Sunken</div>
      <div id="raised" data-surface="raised" data-material="glass">Raised</div>
      <div id="raised-3" data-surface="raised-3" data-material="glass">Raised 3</div>
      <div id="liquid" data-surface="raised" data-material="liquid">Liquid</div>
      <div data-surface="raised"><div id="nested" data-surface="raised" data-material="glass">On a card</div></div>
      <div id="lifted" data-surface="raised data-lifted:up/100" data-material="glass" data-lifted>Lifted</div>`);
    const blur = (id: string) => {
      settle();
      return layer($(id)).backdropFilter;
    };
    expect.soft(blur("flat")).toBe("blur(4px) saturate(1.6)");
    expect.soft(blur("sunken")).toBe("blur(4px) saturate(1.6)");
    expect.soft(blur("raised")).toBe("blur(8px) saturate(1.6)");
    expect.soft(blur("raised-3")).toBe("blur(16px) saturate(1.6)");
    expect.soft(blur("liquid")).toBe("blur(1px) saturate(1.6)");
    expect.soft(blur("nested"), "two levels above the ground").toBe("blur(12px) saturate(1.6)");
    expect.soft(blur("lifted"), "a level up").toBe("blur(12px) saturate(1.6)");
  });

  test("its edge bends what's behind it by its material, out where it rises, in where it sinks, not at all where it's flat", () => {
    dim(100);
    const $ = mount(["flat", "raised", "raised-3", "sunken", "sunken-2"].map((position) => `<div id="${position}" data-surface="${position}" data-material="liquid">Liquid</div>`).join(""));
    const edges = ["flat", "raised", "raised-3", "sunken", "sunken-2"].map((position) => number($(position), "--_material-edge"));
    expect(edges).toEqual([0, 1, 2, -1, -1.5]);
  });

  test("its shadow falls where a solid surface's does, as dark as the sheet is opaque", () => {
    for (const dimmer of [0, 100]) {
      dim(dimmer);
      const $ = mount(`
        <div id="solid" data-surface="raised-2" class="p-4">Solid</div>
        <div id="liquid" data-surface="raised-2" data-material="liquid" class="p-4">Liquid</div>`);
      const [solid, liquid] = ["solid", "liquid"].map((id) => shadows($(id)).filter((shadow) => !shadow.inset)) as [ReturnType<typeof shadows>, ReturnType<typeof shadows>];
      const opaque = fillNow($("liquid")).alpha;
      // The farthest and faintest may be too light to show.
      expect(liquid.length, "its layers").toBeGreaterThanOrEqual(solid.length - 1);
      for (const [index, shadow] of liquid.entries()) {
        const like = solid[index]!;
        expect.soft([shadow.x, shadow.y, shadow.blur, shadow.spread], `dimmer ${dimmer}, layer ${index}: where it falls`).toEqual([like.x, like.y, like.blur, like.spread]);
        expect.soft(shadow.color.alpha, `dimmer ${dimmer}, layer ${index}: how dark, on a sheet ${opaque.toFixed(3)} opaque`).toBeCloseTo(like.color.alpha * opaque, 2);
      }
    }
  });
});

describe("What's on a sheet", () => {
  test("what doesn't stand out of it is part of it, and a raised surface, another color and the ground are pieces of their own", () => {
    dim(100);
    const $ = mount(`
      <div id="sheet" data-surface="raised" data-material="liquid" class="p-4">
        <div id="flat" data-surface="flat">A line <div id="deep" data-surface="sunken">A recess in it</div></div>
        <div id="sunken" data-surface="sunken">A recess</div>
        <div id="ghost" data-surface="data-moving:up" data-moving>What a move shows</div>
        <div id="raised" data-surface="raised">A piece <div id="on-raised" data-surface="sunken">A recess in it</div></div>
        <div id="accent" data-surface="flat" data-color="accent">Another color</div>
        <div id="ground" data-surface="ground">The page</div>
        <div id="closed" data-surface="sunken" data-material="solid">Closed</div>
        <div id="own" data-surface="raised" data-material="liquid">A sheet on it</div>
      </div>`);
    settle();
    const alpha = (id: string) => fillNow($(id)).alpha;
    expect.soft(alpha("flat"), "flat covers none of it").toBe(0);
    for (const id of ["deep", "sunken", "ghost", "own"]) {
      expect.soft(alpha(id), `${id}: shows its tone`).toBeGreaterThan(0.2);
      expect.soft(alpha(id), `${id}: lets light through`).toBeLessThan(0.8);
    }
    for (const id of ["raised", "on-raised", "accent", "ground", "closed"]) expect.soft(alpha(id), `${id}: solid`).toBe(1);
    // Its tone shows more than the sheet alone does: a recess is darker than what's around it.
    const [behindSheet, behindRecess] = [backdrops($("sheet")), backdrops($("sunken"))];
    expect.soft(contrast(behindRecess[1]!, behindSheet[1]!), "a recess reads over white").toBeGreaterThan(1.02);
  });

  test("a solid surface paints the same with data-material=solid and without the attribute, and so does glass at clarity 0", () => {
    for (const dimmer of [0, 50, 100]) {
      dim(dimmer);
      const inside = `Text <span data-text="muted">muted</span><div data-surface="sunken">In it</div>`;
      const $ = mount(`<div id="plain" data-surface="raised">${inside}</div><div id="solid" data-surface="raised" data-material="solid">${inside}</div><div id="shut" data-surface="raised" data-material="glass">${inside}</div>`);
      $("shut").style.setProperty("--config-material-clarity", "0");
      settle();
      for (const id of ["solid", "shut"]) {
        const [one, other] = [$("plain"), $(id)];
        expect.soft(sameColor(fillNow(one), fillNow(other)), `dimmer ${dimmer}, ${id}: its fill`).toBe(true);
        expect.soft(css(other, "color"), `dimmer ${dimmer}, ${id}: its ink`).toBe(css(one, "color"));
        expect.soft([...shadows(other, "::before"), ...shadows(other)].length, `dimmer ${dimmer}, ${id}: its line, light and shadow`).toBe(shadows(one).length);
        expect.soft(layer(other).backdropFilter, `dimmer ${dimmer}, ${id}: no blur`).toBe("blur(0px) saturate(1.6)");
        for (const at of [0, 1]) {
          const [a, b] = [one, other].map((element) => element.children[at]!) as [Element, Element];
          expect.soft([css(b, "color"), css(b, "background-color")], `dimmer ${dimmer}, ${id}: what's on it`).toEqual([css(a, "color"), css(a, "background-color")]);
        }
      }
    }
  });
});

describe("Without the attribute", () => {
  test("a surface is solid, and the toolbar says so, but where it's part of a sheet", () => {
    const material = getAspect("material")!;
    const PLACES = {
      page: ["", ""],
      glass: ['<div data-surface="raised" data-material="glass">', "</div>"],
      "a part of glass": ['<div data-surface="raised" data-material="glass"><div data-surface="flat">', "</div></div>"],
      "a piece on glass": ['<div data-surface="raised" data-material="glass"><div data-surface="raised">', "</div></div>"],
      "a closed part of glass": ['<div data-surface="raised" data-material="glass"><div data-surface="flat" data-material="solid">', "</div></div>"],
    };
    for (const [place, [open, close]] of Object.entries(PLACES)) {
      const onGlass = place === "glass" || place === "a part of glass";
      for (const intents of ['data-surface="flat"', 'data-surface="raised"', 'data-surface="sunken"', 'data-surface="ground"', 'data-surface="flat" data-color="accent"', 'data-surface="hover:up"']) {
        const own = /raised|ground|accent/.test(intents);
        const $ = mount(`${open}<div id="bare" ${intents}>Text</div><div id="glass" ${intents} data-material="glass">Text</div>${close}`);
        const expected = onGlass && !own ? null : "solid";
        expect.soft(defaultOf(material, $("bare")), `${intents} on ${place}`).toBe(expected);
        // What it is doesn't depend on what it's made of now.
        expect.soft(defaultOf(material, $("glass")), `${intents}, glass, on ${place}`).toBe(expected);
        // Solid is what it paints: all of its fill, where it has one.
        if (!intents.includes("hover")) expect.soft(fillNow($("bare")).alpha === 1, `${intents} on ${place}: its fill`).toBe(expected === "solid");
      }
    }
  });
});

describe("Materials an app names", () => {
  test("each is glass but for what the @plugin block sets, live", () => {
    dim(100);
    const $ = mount(["glass", "liquid", "fog"].map((name) => `<div id="${name}" data-surface="flat" data-material="${name}">${name}</div>`).join(""));
    const alpha = (id: string) => {
      settle();
      return fillNow($(id)).alpha;
    };
    expect.soft(alpha("fog"), "fog sets no clarity").toBeCloseTo(alpha("glass"), 4);
    expect.soft(alpha("liquid"), "liquid is clearer").toBeLessThan(alpha("glass") - 0.03);
    expect.soft(layer($("fog")).backdropFilter).toBe("blur(30px) saturate(1.6)");
    configure("--config-material-glass-clarity", "1");
    expect.soft(alpha("fog"), "it follows glass").toBeCloseTo(alpha("liquid"), 4);
    configure("--config-material-fog-clarity", "0");
    expect.soft(alpha("fog"), "its own setting").toBe(1);
  });
});

describe("Where it goes", () => {
  test("glass behind a prefix is solid until it applies, and eases there in one go", async () => {
    dim(100);
    const $ = mount(`<header id="bar" data-surface="raised" data-material="data-scrolled:glass" class="p-4">Bar <span data-surface="sunken">In it</span></header>`);
    settle();
    expect.soft(fillNow($("bar")).alpha, "solid at the top").toBe(1);
    $("bar").setAttribute("data-scrolled", "");
    const frames = await eachFrame(SETTINGS.motionMs + 80, () => ({ alpha: fillNow($("bar")).alpha, blur: Number.parseFloat(layer($("bar")).backdropFilter.slice(5)), running: document.getAnimations().length }));
    const landed = frames.at(-1)!.value;
    expect.soft(landed.running, `every transition ended: none starts again on the way (${frames.map(({ value }) => value.running).join(" ")})`).toBe(0);
    expect.soft(landed.alpha, "glass").toBeCloseTo(0.42, 2);
    expect.soft(landed.blur, "its blur").toBe(8);
    expect.soft(frames.some(({ value }) => value.alpha < 0.99 && value.alpha > landed.alpha + 0.02), "between, on the way").toBe(true);
    expect.soft(frames.some(({ value }) => value.blur > 0.3 && value.blur < 7.7), "and its blur").toBe(true);
  });

  test("its layer is under its content: a class places the element, a dialog keeps its place, a hidden one hides it, and what's fixed inside isn't caught", () => {
    dim(100);
    const glass = 'data-surface="raised" data-material="glass"';
    const $ = mount(`
      <div id="plain" ${glass}>Plain</div>
      <div id="fixed" ${glass} class="fixed">Fixed <i id="inside" class="fixed bottom-0 left-0">Inside</i></div>
      <div id="sticky" ${glass} class="sticky">Sticky</div>
      <dialog id="dialog" ${glass}>Dialog</dialog>
      <div id="popover" popover ${glass}>Popover</div>
      <div id="hidden" ${glass} class="invisible">Hidden</div>
      <div id="round" ${glass} data-corner="1">Round</div>`);
    ($("dialog") as HTMLDialogElement).showModal();
    $("popover").showPopover();
    const position = (id: string) => css($(id), "position");
    expect.soft(["plain", "fixed", "sticky", "dialog", "popover"].map(position)).toEqual(["relative", "fixed", "sticky", "fixed", "fixed"]);
    expect.soft(css($("fixed"), "backdrop-filter"), "the filter is its layer's").toBe("none");
    expect.soft($("inside").getBoundingClientRect().bottom, "at the bottom of the window, not of the sheet").toBe(innerHeight);
    expect.soft(layer($("hidden")).visibility).toBe("hidden");
    expect.soft(layer($("round")).borderTopLeftRadius).toBe(css($("round"), "border-top-left-radius"));
    expect.soft(layer($("plain")).zIndex).toBe("-1");
    expect.soft(css($("plain"), "isolation"), "and not under what the sheet is on").toBe("isolate");
  });

  test("a field, a picture and a menu that scrolls by a class have no such layer: they carry the filter themselves", () => {
    dim(100);
    const $ = mount(`
      <input id="field" data-surface="sunken" data-material="glass" placeholder="Search">
      <img id="logo" data-surface="raised" data-material="glass" alt="">
      <div id="menu" data-surface="raised" data-material="glass" class="max-h-20 overflow-y-auto">Menu</div>`);
    settle();
    for (const [id, blur] of [
      ["field", 4],
      ["logo", 8],
      ["menu", 8],
    ] as const) {
      expect.soft(css($(id), "backdrop-filter"), id).toBe(`blur(${blur}px) saturate(1.6)`);
      expect.soft(layer($(id)).content, `${id}: no layer`).not.toBe('""');
      expect.soft(fillNow($(id)).alpha, `${id}: its fill`).toBeCloseTo(0.45, 1);
      expect.soft(shadows($(id)).some((shadow) => shadow.inset), `${id}: its line`).toBe(true);
    }
  });

  test("the attribute wins over classes: a backdrop filter and before:* do nothing on a sheet", () => {
    dim(100);
    const $ = mount(`<div id="bar" data-surface="raised" data-material="glass" class="backdrop-blur-3xl before:bg-red-500 before:hidden before:backdrop-blur-none p-4">Bar</div>`);
    settle();
    expect.soft(css($("bar"), "background-color")).toBe("rgba(0, 0, 0, 0)");
    expect.soft(layer($("bar")).display).toBe("block");
    expect.soft(layer($("bar")).backdropFilter).toBe("blur(8px) saturate(1.6)");
    expect.soft(sameColor({ ...fillNow($("bar")), alpha: 1 }, WHITE), "its own fill").toBe(true);
  });

  test("without data-surface it does nothing", () => {
    const $ = mount(`<div id="bare" data-material="glass">Bare</div>`);
    expect.soft(css($("bare"), "position")).toBe("static");
    expect.soft(css($("bare"), "backdrop-filter")).toBe("none");
    expect.soft(layer($("bare")).content).toBe("none");
  });

  test("whoever asks for less transparency, or for the system's colors, gets solid surfaces", async () => {
    dim(100);
    const $ = mount(`<div id="bar" data-surface="raised" data-material="liquid" class="p-4">Bar <span id="part" data-surface="sunken">In it</span></div>`);
    for (const media of [{ reducedTransparency: "reduce" }, { forcedColors: "active" }] as const) {
      await emulate(media);
      settle();
      expect.soft(fillNow($("bar")).alpha, `${Object.keys(media)[0]}: its fill`).toBe(1);
      expect.soft(fillNow($("part")).alpha, `${Object.keys(media)[0]}: what's on it`).toBe(1);
      expect.soft(layer($("bar")).backdropFilter, `${Object.keys(media)[0]}: no filter`).toBe("none");
    }
  });
});
