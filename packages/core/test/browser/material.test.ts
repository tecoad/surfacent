// Material: what light does at a surface. Solid stops it, glass lets it
// through, and anything can be behind glass, so what sits on it is measured
// over the worst of it: black and white, whose luminance everything else is
// between, since the browser blends a fill with what's behind it channel by
// channel. Every ink keeps its floor there at any dimmer, at rest and on every
// frame of a change. The level does the rest: the further a sheet is from what's
// behind it, the softer that looks, and its shadow falls where a solid
// surface's does, as dark as the sheet is opaque.

import { describe, expect, test } from "vitest";
import { defaultOf, getAspect } from "../../src/index.ts";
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

/** An ink on a sheet: what it paints, the least contrast it keeps, and the surface it's on. */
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
const PARTS = ['data-surface="flat"', 'data-surface="sunken"', 'data-surface="raised"', 'data-surface="hover:up"', 'data-surface="flat" data-color="accent"', 'data-surface="raised" data-material="ice"'];

/** The inks right on a surface. */
function inksOf(surface: Element, name: string): Ink[] {
  const ink = (kind: string, floor: number, property = "color", pseudo?: string): Ink => {
    const element = surface.querySelector(`:scope > .${kind}, :scope > svg > .${kind}`)!;
    return { kind, name: `${kind} on ${name}`, floor, on: surface, read: () => readColor(getComputedStyle(element, pseudo).getPropertyValue(property)) };
  };
  return [ink("full", 4.5), ink("muted", 3), ink("faint", 2), ink("red", 4.5), ink("tint", 4.5), ink("mark", 3, "fill"), ink("field", 2, "color", "::placeholder"), ink("ring", 3, "outline-color")];
}

/** The worst contrast of each ink, over the darkest and the lightest that could be behind it. */
function read(inks: Ink[], where: string, failures: string[], worst: Map<number, number>): void {
  const behind = new Map<Element, Color[]>();
  for (const { name, floor, on, read: paint } of inks) {
    if (!behind.has(on)) behind.set(on, backdrops(on));
    const color = paint();
    const ratio = Math.min(...behind.get(on)!.map((back) => contrast(color, back)));
    worst.set(floor, Math.min(worst.get(floor) ?? Infinity, ratio));
    if (ratio < floor) failures.push(`${name}, ${where}: ${ratio.toFixed(3)}:1, under ${floor}:1`);
  }
}

/** Says how close to its floor each kind of ink came, and what fell under it. */
function report(title: string, count: number, failures: string[], worst: Map<number, number>): void {
  console.log(`${title}: ${count} inks, ${failures.length} under their floor; the lowest ${[...worst].map(([floor, ratio]) => `${ratio.toFixed(2)} of ${floor}`).join(", ")}`);
  expect(failures.slice(0, 20)).toEqual([]);
}

describe("Legible over anything", () => {
  for (const material of ["glass", "ice"]) {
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
      const worst = new Map<number, number>();
      for (const dimmer of DIMMERS) {
        dim(dimmer);
        settle();
        read(inks, `dimmer ${dimmer}`, failures, worst);
      }
      report(material, inks.length * DIMMERS.length, failures, worst);
    });
  }

  test("and so does its text on every frame of a change: a move, a position, the material itself, and what sits on a sheet that moves", () => {
    const ghost = 'data-surface="data-moving:raised" data-material="ice"';
    const changes = [
      'data-surface="raised data-moving:up-3" data-material="ice"',
      'data-surface="raised data-moving:down-2/100" data-material="ice"',
      'data-surface="flat data-moving:down-2/100" data-material="ice"',
      'data-surface="flat data-moving:raised-3" data-material="ice"',
      'data-surface="raised" data-material="data-moving:ice"',
      'data-surface="sunken data-moving:up" data-material="glass data-moving:solid"',
      'data-surface="raised data-moving:sunken" data-material="ice" data-color="teal-tint"',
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
    const text = eased.filter((ink) => ["full", "muted", "faint", "field"].includes(ink.kind) && !ink.name.includes(ghost) && !ink.name.includes(ghostPart));
    const failures: string[] = [];
    const worst = new Map<number, number>();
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
          read(inks, `dimmer ${dimmer}, ${on ? "there" : "back"} at ${ms}ms`, failures, worst);
          count += inks.length;
        }
        settle();
      }
    }
    report("moving", count, failures, worst);
  });

  test("near the middle of the dimmer, where no ink has contrast to spare, it closes by itself", () => {
    const $ = mount(`<div id="ice" data-surface="raised" data-material="ice" class="p-4">Ice</div>`);
    const alphas = [0, 45, 100].map((dimmer) => {
      dim(dimmer);
      settle();
      return fillNow($("ice")).alpha;
    });
    expect.soft(alphas[0], "on a dark page").toBeLessThan(0.7);
    expect.soft(alphas[1], "in the middle").toBeGreaterThan(0.99);
    expect.soft(alphas[2], "on a light page").toBeLessThan(0.5);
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
      <div id="ice" data-surface="raised" data-material="ice">Ice</div>
      <div data-surface="raised"><div id="nested" data-surface="raised" data-material="glass">On a card</div></div>
      <div id="lifted" data-surface="raised data-lifted:up/100" data-material="glass" data-lifted>Lifted</div>`);
    const blur = (id: string) => {
      settle();
      return layer($(id)).backdropFilter;
    };
    expect.soft(blur("flat")).toBe("blur(12px) saturate(1.6)");
    expect.soft(blur("sunken")).toBe("blur(12px) saturate(1.6)");
    expect.soft(blur("raised")).toBe("blur(24px) saturate(1.6)");
    expect.soft(blur("raised-3")).toBe("blur(48px) saturate(1.6)");
    expect.soft(blur("ice")).toBe("blur(4px) saturate(1.6)");
    expect.soft(blur("nested"), "two levels above the ground").toBe("blur(36px) saturate(1.6)");
    expect.soft(blur("lifted"), "a level up").toBe("blur(36px) saturate(1.6)");
  });

  test("its edge bends what's behind it by its material, out where it rises, in where it sinks, not at all where it's flat", () => {
    dim(100);
    const $ = mount(["flat", "raised", "raised-3", "sunken", "sunken-2"].map((position) => `<div id="${position}" data-surface="${position}" data-material="ice">Ice</div>`).join(""));
    const edges = ["flat", "raised", "raised-3", "sunken", "sunken-2"].map((position) => number($(position), "--_material-edge"));
    expect(edges).toEqual([0, 1, 2, -1, -1.5]);
  });

  test("its shadow falls where a solid surface's does, as dark as the sheet is opaque", () => {
    for (const dimmer of [0, 100]) {
      dim(dimmer);
      const $ = mount(`
        <div id="solid" data-surface="raised-2" class="p-4">Solid</div>
        <div id="ice" data-surface="raised-2" data-material="ice" class="p-4">Ice</div>`);
      const [solid, ice] = ["solid", "ice"].map((id) => shadows($(id)).filter((shadow) => !shadow.inset)) as [ReturnType<typeof shadows>, ReturnType<typeof shadows>];
      const opaque = fillNow($("ice")).alpha;
      // The farthest and faintest may be too light to show.
      expect(ice.length, "its layers").toBeGreaterThanOrEqual(solid.length - 1);
      for (const [index, shadow] of ice.entries()) {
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
      <div id="sheet" data-surface="raised" data-material="ice" class="p-4">
        <div id="flat" data-surface="flat">A line <div id="deep" data-surface="sunken">A recess in it</div></div>
        <div id="sunken" data-surface="sunken">A recess</div>
        <div id="ghost" data-surface="data-moving:up" data-moving>What a move shows</div>
        <div id="raised" data-surface="raised">A piece <div id="on-raised" data-surface="sunken">A recess in it</div></div>
        <div id="accent" data-surface="flat" data-color="accent">Another color</div>
        <div id="ground" data-surface="ground">The page</div>
        <div id="closed" data-surface="sunken" data-material="solid">Closed</div>
        <div id="own" data-surface="raised" data-material="ice">A sheet on it</div>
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
    const $ = mount(["glass", "ice", "fog"].map((name) => `<div id="${name}" data-surface="flat" data-material="${name}">${name}</div>`).join(""));
    const alpha = (id: string) => {
      settle();
      return fillNow($(id)).alpha;
    };
    expect.soft(alpha("fog"), "fog sets no clarity").toBeCloseTo(alpha("glass"), 4);
    expect.soft(alpha("ice"), "ice is clearer").toBeLessThan(alpha("glass") - 0.1);
    expect.soft(layer($("fog")).backdropFilter).toBe("blur(30px) saturate(1.6)");
    configure("--config-material-glass-clarity", "1");
    expect.soft(alpha("fog"), "it follows glass").toBeCloseTo(alpha("ice"), 4);
    configure("--config-material-ice-clarity", "0");
    expect.soft(alpha("ice"), "its own setting").toBe(1);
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
    expect.soft(landed.alpha, "glass").toBeCloseTo(0.733, 2);
    expect.soft(landed.blur, "its blur").toBe(24);
    expect.soft(frames.some(({ value }) => value.alpha < 0.99 && value.alpha > landed.alpha + 0.02), "between, on the way").toBe(true);
    expect.soft(frames.some(({ value }) => value.blur > 1 && value.blur < 23), "and its blur").toBe(true);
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
      ["field", 12],
      ["logo", 24],
      ["menu", 24],
    ] as const) {
      expect.soft(css($(id), "backdrop-filter"), id).toBe(`blur(${blur}px) saturate(1.6)`);
      expect.soft(layer($(id)).content, `${id}: no layer`).not.toBe('""');
      expect.soft(fillNow($(id)).alpha, `${id}: its fill`).toBeCloseTo(0.74, 1);
      expect.soft(shadows($(id)).some((shadow) => shadow.inset), `${id}: its line`).toBe(true);
    }
  });

  test("the attribute wins over classes: a backdrop filter and before:* do nothing on a sheet", () => {
    dim(100);
    const $ = mount(`<div id="bar" data-surface="raised" data-material="glass" class="backdrop-blur-3xl before:bg-red-500 before:hidden before:backdrop-blur-none p-4">Bar</div>`);
    settle();
    expect.soft(css($("bar"), "background-color")).toBe("rgba(0, 0, 0, 0)");
    expect.soft(layer($("bar")).display).toBe("block");
    expect.soft(layer($("bar")).backdropFilter).toBe("blur(24px) saturate(1.6)");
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
    const $ = mount(`<div id="bar" data-surface="raised" data-material="ice" class="p-4">Bar <span id="part" data-surface="sunken">In it</span></div>`);
    for (const media of [{ reducedTransparency: "reduce" }, { forcedColors: "active" }] as const) {
      await emulate(media);
      settle();
      expect.soft(fillNow($("bar")).alpha, `${Object.keys(media)[0]}: its fill`).toBe(1);
      expect.soft(fillNow($("part")).alpha, `${Object.keys(media)[0]}: what's on it`).toBe(1);
      expect.soft(layer($("bar")).backdropFilter, `${Object.keys(media)[0]}: no filter`).toBe("none");
    }
  });
});
