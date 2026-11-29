// API-DRAFT.md, "Casos que precisam funcionar" › "Interação": up and down move
// a surface from wherever it is, by a share of a level (surface-up and
// surface-down, 60%) or the one after `/`. Measured as levels: the tone a move
// lands on, from the tone at rest, in steps. Most rows sit half dimmed, so no
// tone reaches black or white; at the light default (the dimmer at 100, where
// a light system starts) a raised tone is already white, and a move shows in
// its elevation: its top-edge light and the shadow it casts.

import { beforeEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import {
  castOffset,
  color,
  colorNow,
  composite,
  conditions,
  contrast,
  css,
  dim,
  eachFrame,
  edgeLine,
  emulate,
  ground,
  hover,
  levels,
  mount,
  moveTo,
  NARROW,
  number,
  press,
  release,
  rest,
  SETTINGS,
  sameColor,
  settle,
  styleRules,
  tap,
  tone,
  touchscreen,
  visibleShadows,
} from "./helpers.ts";
import "./fixtures/main.css";

/** The transitions running on an element now. */
function transitionsOf(element: Element): CSSTransition[] {
  return element.getAnimations().filter((animation): animation is CSSTransition => animation instanceof CSSTransition);
}

/** How far a pointer action moves an element, in levels, from where it rests. */
async function moved(element: Element, act: () => Promise<void>): Promise<number> {
  const resting = tone(element);
  await act();
  return levels(resting, tone(element));
}

/** Expects an element to be easing `property` now, over surface-motion. */
function expectEasing(element: Element, property: string, change: string): void {
  const transitions = transitionsOf(element);
  const names = transitions.map((transition) => transition.transitionProperty);
  expect.soft(names, `${change}: ${property} eases`).toContain(property);
  for (const transition of transitions) {
    const timing = transition.effect?.getComputedTiming();
    expect.soft(timing?.duration, `${change}: ${transition.transitionProperty}`).toBe(SETTINGS.motionMs);
    expect.soft(String(timing?.easing), `${change}: ${transition.transitionProperty}`).toMatch(/^linear\(/);
  }
}

type Color = ReturnType<typeof colorNow>;
const CHANNELS = ["l", "a", "b", "alpha"] as const;

/** How far apart two colors are, in OKLab with their alpha. */
function distance(one: Color, other: Color): number {
  return Math.hypot(...CHANNELS.map((channel) => one[channel] - other[channel]));
}

/** How far `color` has gone on the way from `from` to `to`, as a share, and how far off that way it is. */
function along(color: Color, from: Color, to: Color): { share: number; off: number } {
  const way = CHANNELS.map((channel) => to[channel] - from[channel]);
  const gone = CHANNELS.map((channel) => color[channel] - from[channel]);
  const length = way.reduce((sum, step) => sum + step * step, 0);
  const share = gone.reduce((sum, step, index) => sum + step * way[index]!, 0) / length;
  return { share, off: Math.hypot(...gone.map((step, index) => step - share * way[index]!)) };
}

describe("Interação", () => {
  beforeEach(() => dim(50));

  test('data-surface="raised hover:up", hovered: rises 60% of a level, the global default', async () => {
    const $ = mount(`<button id="button" data-surface="raised hover:up" class="p-4">Publish</button>`);
    expect.soft(await moved($("button"), () => hover($("button")))).toBeCloseTo(SETTINGS.share, 3);
    expect(number($("button"), "--_surface-dz-move")).toBeCloseTo(SETTINGS.share, 3);
  });

  test("hover:up-2/50, hovered: rises 1 level", async () => {
    const $ = mount(`<button id="button" data-surface="raised hover:up-2/50" class="p-4">Publish</button>`);
    expect(await moved($("button"), () => hover($("button")))).toBeCloseTo(1, 3);
  });

  test("hover:up-3, hovered: rises 1.8 levels, three times the default", async () => {
    const $ = mount(`<article id="card" data-surface="raised hover:up-3" class="p-4">Featured</article>`);
    expect(await moved($("card"), () => hover($("card")))).toBeCloseTo(1.8, 3);
  });

  test("active:down-2/100, pressed: sinks 2 levels", async () => {
    const $ = mount(`<button id="button" data-surface="raised active:down-2/100" class="p-4">Delete</button>`);
    try {
      expect(await moved($("button"), () => press($("button")))).toBeCloseTo(-2, 3);
    } finally {
      await release();
    }
  });

  test("hover:up/50 active:down/0, hovered and pressed: back where it rests, a move of 0 over the hover's", async () => {
    const $ = mount(`<button id="button" data-surface="raised hover:up/50 active:down/0" class="p-4">Publish</button>`);
    try {
      const resting = tone($("button"));
      await hover($("button"));
      expect.soft(levels(resting, tone($("button"))), "hovered").toBeCloseTo(0.5, 3);
      await press($("button"));
      expect(levels(resting, tone($("button"))), "hovered and pressed").toBeCloseTo(0, 3);
    } finally {
      await release();
    }
  });

  test("hover:up active:down, hovered and pressed: sinks, Tailwind puts active: after hover:", async () => {
    const $ = mount(`<button id="button" data-surface="raised hover:up active:down" class="p-4">Publish</button>`);
    try {
      expect(await moved($("button"), () => press($("button")))).toBeCloseTo(-SETTINGS.share, 3);
    } finally {
      await release();
    }
  });

  test('data-surface="hover:up aria-selected:raised", selected and hovered: rises from raised', async () => {
    const $ = mount(`<button id="tab" role="tab" aria-selected="true" data-surface="hover:up aria-selected:raised" class="p-4">Month</button>`);
    expect.soft(levels(ground(), tone($("tab"))), "selected: raised").toBeCloseTo(1, 3);
    await hover($("tab"));
    expect(levels(ground(), tone($("tab"))), "selected and hovered: raised, up 0.6").toBeCloseTo(1 + SETTINGS.share, 3);
  });

  test("data-dragging:down on the thumb, dragged off it: it stays down", async () => {
    const $ = mount(`
      <div id="track" data-surface="sunken" data-corner="pill" class="flex h-6 w-64 items-center p-1">
        <span id="thumb" data-surface="raised-2 hover:up active:down data-dragging:down" data-color="neutral" data-corner="pill" class="block size-4"></span>
        <span id="rail" class="ms-auto block h-4 w-24"></span>
      </div>
      <div id="away" class="mt-10 h-10">Away from the slider</div>`);
    const thumb = $("thumb");
    const resting = tone(thumb);
    try {
      // Pressed on the thumb, then dragged off it.
      await press(thumb);
      thumb.setAttribute("data-dragging", "");
      await moveTo($("away"));
      expect.soft(levels(resting, tone(thumb)), "pressed on it, dragged off it").toBeCloseTo(-SETTINGS.share, 3);
      await release();
      expect.soft(levels(resting, tone(thumb)), "released, still dragging").toBeCloseTo(-SETTINGS.share, 3);
      thumb.removeAttribute("data-dragging");
      expect.soft(levels(resting, tone(thumb)), "the drag ended").toBeCloseTo(0, 3);
      // A slider that captures the pointer on its track: the thumb is neither hovered nor active.
      await press($("rail"));
      thumb.setAttribute("data-dragging", "");
      await moveTo($("away"));
      expect.soft(thumb.matches(":active, :hover"), "the thumb itself is neither active nor hovered").toBe(false);
      expect(levels(resting, tone(thumb)), "dragged from the track").toBeCloseTo(-SETTINGS.share, 3);
    } finally {
      await release();
    }
  });

  test("group-hover:up on a child: rises on the group's hover", async () => {
    const $ = mount(`
      <a href="#report" class="group flex items-center gap-3 p-2">
        <div id="thumbnail" data-surface="raised group-hover:up" data-corner="1" class="size-12"></div>
        <span id="label">Report</span>
      </a>`);
    expect(await moved($("thumbnail"), () => hover($("label")))).toBeCloseTo(SETTINGS.share, 3);
  });

  test("focus-within:up on a wrapper with an input: rises while the input has focus", () => {
    const $ = mount(`
      <label id="field" data-surface="sunken focus-within:up" data-corner="concentric" class="flex items-center gap-2 px-(--density-inset)">
        <span>⌕</span><input id="input" class="h-(--density-control)" placeholder="Search">
      </label>`);
    const resting = tone($("field"));
    $("input").focus();
    expect.soft(levels(resting, tone($("field"))), "focused").toBeCloseTo(SETTINGS.share, 3);
    $("input").blur();
    expect(levels(resting, tone($("field"))), "blurred").toBeCloseTo(0, 3);
  });

  test('a move on disabled or aria-disabled="true": doesn\'t happen, inside a disabled container either', async () => {
    const $ = mount(`
      <button id="disabled" disabled data-surface="raised hover:up active:down" class="p-4">Disabled</button>
      <div id="aria-disabled" role="button" aria-disabled="true" data-surface="raised hover:up active:down" class="p-4">Aria-disabled</div>
      <div role="menu" aria-disabled="true" data-surface="raised" class="p-2">
        <div id="menu-item" role="menuitem" data-surface="hover:up active:down" class="p-2">Rename</div>
      </div>
      <fieldset disabled>
        <legend class="p-2">Shipping</legend>
        <div id="fieldset-card" data-surface="raised hover:up active:down" class="p-4">Card</div>
        <legend><button id="second-legend" data-surface="raised hover:up active:down" class="p-2">Not the first legend</button></legend>
      </fieldset>
      <fieldset disabled><fieldset><legend><span id="nested-legend" data-surface="raised hover:up active:down" class="block p-2">In a fieldset the outer one disables</span></legend></fieldset></fieldset>
      <button id="disabled-row" disabled class="group p-2"><span id="part" data-surface="raised group-hover:up" class="block p-2">Part</span></button>`);
    for (const id of ["disabled", "aria-disabled", "menu-item", "fieldset-card", "second-legend", "nested-legend"]) {
      expect.soft(await moved($(id), () => hover($(id))), `${id}, hovered`).toBeCloseTo(0, 3);
      try {
        expect.soft(await moved($(id), () => press($(id))), `${id}, pressed`).toBeCloseTo(0, 3);
      } finally {
        await release();
      }
      expect.soft(number($(id), "--_surface-dz-move"), `${id}: no move`).toBe(0);
    }
    // A part of a disabled control doesn't rise with it.
    await hover($("disabled-row"));
    expect.soft($("disabled-row").matches(":hover"), "the disabled row is hovered").toBe(true);
    expect(number($("part"), "--_surface-dz-move"), "the part of a disabled row").toBe(0);
  });

  // HTML leaves a disabled fieldset's first legend enabled: a checkbox there
  // that turns the fieldset on is the spec's own pattern.
  test("a move in the first legend of a disabled fieldset: happens, as HTML leaves it enabled", async () => {
    const $ = mount(`
      <fieldset disabled>
        <legend class="p-2">
          <button id="legend-button" data-surface="raised hover:up active:down" class="p-2">Enable shipping</button>
          <span id="legend-part" data-surface="raised hover:up" class="inline-block p-2">Part</span>
        </legend>
        <div class="p-4">Address</div>
      </fieldset>
      <fieldset disabled><legend id="legend" data-surface="raised hover:up active:down" class="p-2">Billing</legend></fieldset>`);
    expect.soft($("legend-button").matches(":disabled"), "HTML leaves the button enabled").toBe(false);
    for (const id of ["legend-button", "legend-part", "legend"]) {
      await rest();
      expect.soft(await moved($(id), () => hover($(id))), `${id}, hovered`).toBeCloseTo(SETTINGS.share, 3);
    }
    await rest();
    try {
      expect(await moved($("legend-button"), () => press($("legend-button"))), "legend-button, pressed").toBeCloseTo(-SETTINGS.share, 3);
    } finally {
      await release();
    }
  });

  test("a tap on a phone: nothing stays raised after it", async () => {
    const $ = mount(`<button id="button" data-surface="raised hover:up active:down" class="p-4">Publish</button>`);
    const resting = tone($("button"));
    await touchscreen(true);
    await tap($("button"));
    expect.soft(levels(resting, tone($("button"))), `after the tap (the button is ${$("button").matches(":hover") ? "" : "not "}:hover)`).toBeCloseTo(0, 3);
    // Hover moves only where a pointer hovers: Tailwind's hover: is @media (hover: hover).
    const rule = styleRules().find((entry) => entry.selectorText.startsWith('[data-surface~="hover:up"]'));
    expect(rule && conditions(rule)).toContain("@media (hover: hover)");
  });

  test('data-surface="hover:up active:down" with no position: no paint nor line at rest; while it moves, a surface of its level', async () => {
    const $ = mount(`<button id="ghost" data-surface="hover:up active:down" class="h-(--density-control) px-(--density-inset)">Cancel</button>`);
    const ghost = $("ghost");
    expect.soft(color(ghost, "background-color").alpha, `at rest, no fill: ${css(ghost, "background-color")}`).toBe(0);
    expect.soft(visibleShadows(ghost), "at rest, no line nor shadow").toEqual([]);
    expect.soft(sameColor(color(ghost), color(document.body)), `at rest, the text around it: ${css(ghost, "color")}`).toBe(true);
    await hover(ghost);
    expect.soft(color(ghost, "background-color").alpha, "hovered, a fill").toBe(1);
    expect.soft(levels(ground(), tone(ghost)), "hovered, up from the page").toBeCloseTo(SETTINGS.share, 3);
    // A surface of its level, as flat draws one: the line. Risen above the
    // page (D8), it casts the shadow of a raised surface at that level.
    expect.soft(edgeLine(ghost), `hovered, the line: ${css(ghost, "box-shadow")}`).not.toBeNull();
    expect.soft(castOffset(ghost), `hovered, the cast shadow of 0.6 levels: ${css(ghost, "box-shadow")}`).toBeCloseTo(SETTINGS.shadowDistance * SETTINGS.share, 2);
    try {
      await press(ghost);
      expect.soft(color(ghost, "background-color").alpha, "pressed, a fill").toBe(1);
      expect.soft(edgeLine(ghost), `pressed, the line: ${css(ghost, "box-shadow")}`).not.toBeNull();
      expect.soft(castOffset(ghost), "pressed, below the page: no cast shadow").toBe(0);
      expect(levels(ground(), tone(ghost)), "pressed, down from the page").toBeCloseTo(-SETTINGS.share, 3);
    } finally {
      await release();
    }
  });

  // D8: the cast comes from the level a surface reaches above its parent, whatever its position.
  test("a move up casts like a raised surface at the level it reaches, flat's too; a sunken surface moving up stays below its parent and casts nothing", async () => {
    const $ = mount(`
      <div id="flat" data-surface="flat hover:up" class="p-4">Flat</div>
      <div id="sunken" data-surface="sunken hover:up" class="mt-4 p-4">Sunken</div>`);
    expect.soft(castOffset($("flat")), `flat at rest casts nothing: ${css($("flat"), "box-shadow")}`).toBe(0);
    await hover($("flat"));
    expect.soft(number($("flat"), "--_surface-z"), "flat hovered: 0.6 above the page").toBeCloseTo(SETTINGS.share, 3);
    expect.soft(castOffset($("flat")), `flat hovered: a raised surface's cast at 0.6 (${css($("flat"), "box-shadow")})`).toBeCloseTo(SETTINGS.shadowDistance * SETTINGS.share, 2);
    await hover($("sunken"));
    expect.soft(number($("sunken"), "--_surface-z"), "sunken hovered: still below the page").toBeCloseTo(SETTINGS.share - 1, 3);
    expect(castOffset($("sunken")), `sunken hovered casts nothing: ${css($("sunken"), "box-shadow")}`).toBe(0);
  });

  test("a change behind a prefix: eases over surface-motion", async () => {
    const $ = mount(`
      <button id="button" data-surface="raised hover:up" class="p-4">Publish</button>
      <button id="tab" role="tab" aria-selected="false" data-surface="flat aria-selected:raised" class="p-4">Month</button>`);
    settle();
    await hover($("button"));
    expectEasing($("button"), "background-color", "a move (hover:up)");
    settle();
    $("tab").setAttribute("aria-selected", "true");
    expectEasing($("tab"), "background-color", "a position (aria-selected:raised)");
    expectEasing($("tab"), "box-shadow", "a position (aria-selected:raised)");
  });

  test("a change behind a prefix on any attribute: eases over surface-motion, off a surface too", async () => {
    const $ = mount(`
      <a id="link" href="#invoices" data-color="neutral hover:accent" class="p-2">Invoices</a>
      <a href="#report" class="group flex items-center gap-2 p-2">
        <svg id="icon" data-color="neutral group-hover:accent" class="size-4" viewBox="0 0 4 4"><rect width="4" height="4" fill="currentColor" /></svg>
        <span id="report">Report</span>
      </a>
      <button id="month" data-text="caption-muted hover:caption" class="p-2">Month</button>
      <button id="switch" role="switch" aria-checked="false" data-surface="sunken" data-color="aria-checked:accent" class="p-2">Switch</button>
      <input id="box" type="checkbox" checked data-color="neutral hover:accent">
      <section id="section" data-surface="raised" data-corner="0 md:1" class="p-4">Section</section>`);
    settle();
    // A color's text eases through the variable it paints it with, which
    // holds currentcolor without a value (keptColor()).
    await hover($("link"));
    expectEasing($("link"), "--_color-color", 'a link\'s color (data-color="neutral hover:accent")');
    settle();
    await hover($("box"));
    expectEasing($("box"), "accent-color", 'a checkbox\'s mark (data-color="neutral hover:accent")');
    settle();
    await hover($("report"));
    expectEasing($("icon"), "--_color-color", 'an icon in its group (data-color="neutral group-hover:accent")');
    settle();
    // A text's ink is found on every frame from its share, which eases (D14).
    await hover($("month"));
    expectEasing($("month"), "--_text-ink", 'a text\'s ink (data-text="caption-muted hover:caption")');
    settle();
    $("switch").setAttribute("aria-checked", "true");
    expectEasing($("switch"), "background-color", 'a surface\'s color (data-color="aria-checked:accent")');
    settle();
    await page.viewport(NARROW, 600);
    expectEasing($("section"), "border-top-left-radius", 'a corner (data-corner="0 md:1")');
  });

  // D10: an element eases only what its own attributes paint. What its classes
  // change otherwise is theirs, and behaves as it does without the attribute.
  test("a class-driven change to what no attribute on the element paints: no transition, as without the attribute", async () => {
    const cases = [
      { id: "corner-fill", attribute: 'data-corner="1"', classes: "bg-blue-500 hover:bg-blue-700", property: "background-color", change: "hover" },
      { id: "text-ring", attribute: 'data-text="caption"', classes: "ring-red-500 aria-pressed:ring-2", property: "box-shadow", change: "aria-pressed" },
      { id: "density-selected", attribute: 'data-density="tight"', classes: "bg-red-100 aria-selected:bg-red-300", property: "background-color", change: "aria-selected" },
      { id: "text-fill", attribute: 'data-text="caption"', classes: "bg-white hover:bg-red-500", property: "background-color", change: "hover" },
      { id: "color-fill", attribute: 'data-color="red"', classes: "bg-white hover:bg-blue-500", property: "background-color", change: "hover" },
      { id: "density-fill", attribute: 'data-density="tight"', classes: "bg-white hover:bg-red-500", property: "background-color", change: "hover" },
      { id: "corner-shadow", attribute: 'data-corner="1"', classes: "shadow-sm hover:shadow-xl", property: "box-shadow", change: "hover" },
    ];
    const $ = mount(
      cases
        .map(
          ({ id, attribute, classes }) => `
            <button id="${id}" ${attribute} aria-pressed="false" aria-selected="false" class="p-2 ${classes}">With</button>
            <button id="${id}-without" aria-pressed="false" aria-selected="false" class="p-2 ${classes}">Without</button>`,
        )
        .join(""),
    );
    settle();
    for (const { id, attribute, classes, property, change } of cases) {
      for (const element of [$(id), $(`${id}-without`)]) {
        const before = css(element, property);
        if (change === "hover") await hover(element);
        else element.setAttribute(change, "true");
        const running = transitionsOf(element).map((transition) => transition.transitionProperty);
        const at = `${element.id} (${element.id.endsWith("-without") ? "" : `${attribute} `}class="${classes}"), ${change}`;
        expect.soft(running, `${at}: nothing eases`).toEqual([]);
        expect.soft(css(element, property), `${at}: the class changes ${property}`).not.toBe(before);
      }
    }
  });

  // Classes win there too: a transition class replaces the attribute's easing.
  test("a transition class on an element with an attribute: replaces its easing, as classes do", async () => {
    const $ = mount(`<button id="button" data-surface="raised hover:up" class="p-4 transition-transform">Publish</button>`);
    settle();
    const before = css($("button"), "background-color");
    await hover($("button"));
    expect.soft(transitionsOf($("button")).map((transition) => transition.transitionProperty), "only what the class eases").toEqual([]);
    expect(css($("button"), "background-color"), "the move still changes the fill").not.toBe(before);
  });

  // D10: where an element keeps the color around it (a ghost at rest, a color
  // with no value yet), that color isn't its paint: it follows it frame by
  // frame, as an element without the attribute does, instead of easing after it.
  // A neutral ghost at rest too, and a ghost that is a link, which Chrome would
  // ease after the color around it if its own color eased.
  test("what keeps the color around it follows that color while it eases: a ghost at rest, a color with no value yet", async () => {
    dim(100);
    const $ = mount(`
      <button id="ghost" data-surface="hover:up active:down" class="p-2">Cancel</button>
      <button id="neutral-ghost" data-surface="hover:up active:down" data-color="neutral" class="p-2">Skip</button>
      <a id="ghost-link" href="#settings" data-surface="hover:up active:down" class="p-2">Settings</a>
      <a id="link" href="#invoices" data-color="aria-current:accent" class="p-2">Invoices</a>
      <div id="card" data-surface="raised" class="p-4">
        <button id="card-ghost" data-surface="hover:up active:down" class="p-2">Esc</button>
        <button id="card-neutral-ghost" data-surface="hover:up active:down" data-color="neutral" class="p-2">Undo</button>
        <svg id="icon" data-color="group-hover:accent" class="size-4" viewBox="0 0 4 4"><rect width="4" height="4" fill="currentColor" /></svg>
      </div>`);
    settle();
    dim(0);
    const ids = ["ghost", "neutral-ghost", "ghost-link", "link", "card", "card-ghost", "card-neutral-ghost", "icon"] as const;
    const samples = await eachFrame(SETTINGS.motionMs + 40, () => ({
      page: colorNow(document.body),
      ...(Object.fromEntries(ids.map((id) => [id, colorNow($(id))])) as Record<(typeof ids)[number], Color>),
    }));
    expect.soft(samples.length, "frames read while the page eases").toBeGreaterThan(3);
    expect.soft(sameColor(samples[0]!.value.page, samples.at(-1)!.value.page), "the page's ink eases from dark to light").toBe(false);
    for (const [id, around] of [
      ["ghost", "page"],
      ["neutral-ghost", "page"],
      ["ghost-link", "page"],
      ["link", "page"],
      ["card-ghost", "card"],
      ["card-neutral-ghost", "card"],
      ["icon", "card"],
    ] as const) {
      const behind = samples.filter(({ value }) => !sameColor(value[id], value[around])).map(({ at, value }) => `${Math.round(at)}ms: L ${value[id].l.toFixed(3)}, around it ${value[around].l.toFixed(3)}`);
      expect.soft(behind, `${id}: the color around it on every frame`).toEqual([]);
    }
  });

  // The draft's row "Troca de valor por prefixo: anima": a return to no value
  // is a change behind a prefix too. A ghost leaving its move eases its text
  // back to the color around it with its fill, over surface-motion, whatever
  // that color is: a color's, a muted ink, a class's.
  test("a ghost leaving its move: its text eases back to the color around it with its fill, whatever that color is", async () => {
    const off: string[] = [];
    for (const dimmer of [100, 50, 0]) {
      dim(dimmer);
      const $ = mount(`
        <div data-color="red"><button id="red" data-surface="hover:up active:down" class="p-2">Delete</button></div>
        <div data-text="muted"><button id="muted" data-surface="hover:up active:down" class="p-2">Skip</button></div>
        <div class="text-blue-700"><button id="blue" data-surface="hover:up active:down" class="p-2">Open</button></div>`);
      settle();
      for (const id of ["red", "muted", "blue"]) {
        const at = `dimmer ${dimmer}, ${id}`;
        await hover($(id));
        settle();
        const moving = colorNow($(id));
        const lit = colorNow($(id), "background-color").alpha;
        await rest();
        const frames = await eachFrame(SETTINGS.motionMs + 40, () => ({ text: colorNow($(id)), fill: colorNow($(id), "background-color").alpha }));
        const resting = color($(id));
        expect.soft(lit, `${at}: moving, it shows its fill`).toBeGreaterThan(0.5);
        // Nothing to ease where the ink it moves with is the color around it.
        if (distance(moving, resting) < 0.02) continue;
        for (const frame of frames) {
          const fill = 1 - frame.value.fill / lit;
          const text = along(frame.value.text, moving, resting);
          if (text.off > 0.01 || Math.abs(text.share - fill) > 0.05) {
            off.push(`${at}, ${Math.round(frame.at)}ms: the text ${text.share.toFixed(2)} of the way back (${text.off.toFixed(3)} off it), the fill ${fill.toFixed(2)}`);
          }
        }
        const between = frames.filter(({ value }) => along(value.text, moving, resting).share < 0.9);
        expect.soft(between.length, `${at}: the text on its way back on some frame (L ${moving.l.toFixed(3)} to ${resting.l.toFixed(3)})`).toBeGreaterThan(0);
      }
    }
    expect(off).toEqual([]);
  });

  // Text inside it with data-text takes its ink from the same place, so it
  // eases with it, at every frame.
  test("text inside an element returning to no value: the same color as it on every frame", async () => {
    const off: string[] = [];
    for (const dimmer of [100, 50, 0]) {
      dim(dimmer);
      const $ = mount(`
        <a id="link" href="#invoices" data-color="hover:accent" class="p-2">Invoices <span id="link-caption" data-text="caption">3 due</span></a>
        <div data-color="red"><button id="ghost" data-surface="hover:up active:down" class="p-2">Delete <span id="ghost-caption" data-text="caption">Del</span></button></div>`);
      settle();
      for (const id of ["link", "ghost"]) {
        await hover($(id));
        settle();
        const moving = colorNow($(id));
        await rest();
        const frames = await eachFrame(SETTINGS.motionMs + 40, () => ({ own: colorNow($(id)), inside: colorNow($(`${id}-caption`)) }));
        const resting = color($(id));
        for (const { at, value } of frames) {
          if (!sameColor(value.own, value.inside)) off.push(`dimmer ${dimmer}, ${id}, ${Math.round(at)}ms: L ${value.own.l.toFixed(3)}, the caption ${value.inside.l.toFixed(3)}`);
        }
        if (distance(moving, resting) < 0.02) continue;
        const between = frames.filter(({ value }) => along(value.own, moving, resting).share < 0.9);
        expect.soft(between.length, `dimmer ${dimmer}, ${id}: eases back (L ${moving.l.toFixed(3)} to ${resting.l.toFixed(3)})`).toBeGreaterThan(0);
      }
    }
    expect(off).toEqual([]);
  });

  test("a surface on a moving surface: keeps its level above it all the way, and lands with it", async () => {
    for (const move of ["hover:up", "hover:up-3"]) {
      const $ = mount(`<div id="card" data-surface="raised ${move}" class="p-10"><span id="child" data-surface="raised" class="block p-4">Child</span></div>`);
      settle();
      const card = $("card");
      const child = $("child");
      await hover(card);
      const samples = await eachFrame(SETTINGS.motionMs + 120, () => ({
        card: colorNow(card, "background-color").l,
        child: colorNow(child, "background-color").l,
      }));
      const landed = { card: color(card, "background-color").l, child: color(child, "background-color").l };
      expect.soft(levels(landed.card, landed.child), `${move}: landed, one level above`).toBeCloseTo(1, 1);
      for (const { at, value } of samples) {
        expect.soft(levels(value.card, value.child), `${move}, ${Math.round(at)}ms: the child, from the card`).toBeGreaterThan(0.9);
        expect.soft(levels(value.card, value.child), `${move}, ${Math.round(at)}ms: the child, from the card`).toBeLessThan(1.1);
      }
      const late = samples.filter(({ at }) => at > SETTINGS.motionMs + 40);
      expect.soft(late.length, `${move}: read after surface-motion`).toBeGreaterThan(0);
      for (const { at, value } of late) expect.soft(Math.abs(value.child - landed.child), `${move}, ${Math.round(at)}ms: the child has landed`).toBeLessThan(0.001);
      await rest();
    }
  });

  test("a new dimmer: every surface eases with the page, each keeping its level", async () => {
    dim(100);
    const $ = mount(`<div id="card" data-surface="raised" class="p-6"><div id="well" data-surface="sunken" class="p-4">Well</div></div>`);
    settle();
    dim(0);
    expectEasing(document.body, "background-color", "the page, dimmer 100 to 0");
    const samples = await eachFrame(SETTINGS.motionMs + 40, () => ({
      card: colorNow($("card"), "background-color").l,
      well: colorNow($("well"), "background-color").l,
    }));
    for (const { at, value } of samples) {
      expect.soft(levels(value.card, value.well), `${Math.round(at)}ms: the well, from the card`).toBeGreaterThan(-1.15);
      expect.soft(levels(value.card, value.well), `${Math.round(at)}ms: the well, from the card`).toBeLessThan(-0.85);
    }
  });

  test("prefers-reduced-motion: changes without easing", async () => {
    await emulate({ reducedMotion: "reduce" });
    const $ = mount(`
      <button id="button" data-surface="raised hover:up" class="p-4">Publish</button>
      <a id="link" href="#invoices" data-color="neutral hover:accent" class="p-2">Invoices</a>`);
    const resting = tone($("button"));
    await hover($("button"));
    expect.soft(transitionsOf($("button")).map((transition) => transition.transitionProperty), "no transitions").toEqual([]);
    const fill = getComputedStyle($("button")).backgroundColor;
    expect.soft(fill, "the fill is already where it lands").toBe(css($("button"), "background-color"));
    expect.soft(levels(resting, tone($("button")))).toBeCloseTo(SETTINGS.share, 3);
    await hover($("link"));
    expect(transitionsOf($("link")).map((transition) => transition.transitionProperty), "a color: no transitions").toEqual([]);
  });
});

// The dimmer at 100, where a light system starts: raised is already white, so
// a move shows in the elevation it paints, and a ghost in its line. A move up
// casts from the level it reaches above the parent, whatever the position
// (D8), so flat and a ghost rising in a white card show it too.
describe("Interação, at the light default", () => {
  test.each([
    ["raised hover:up", 1.6],
    ["raised hover:up-2/50", 2],
    ["raised hover:up-3", 2.8],
  ])('data-surface="%s", hovered: its elevation reaches %s, and its shadow reaches further', async (value, elevation) => {
    const $ = mount(`<button id="button" data-surface="${value}" class="p-4">Publish</button>`);
    const button = $("button");
    expect.soft(tone(button), "raised on the lightest ground: white").toBe(1);
    const resting = castOffset(button);
    expect.soft(resting, "the cast shadow of one level").toBeCloseTo(SETTINGS.shadowDistance, 3);
    await hover(button);
    expect.soft(number(button, "--_surface-z"), "its elevation").toBeCloseTo(elevation, 3);
    expect(castOffset(button), `the cast shadow: ${css(button, "box-shadow")}`).toBeCloseTo(SETTINGS.shadowDistance * elevation, 2);
  });

  test("a ghost in a raised card, hovered and pressed: a surface of its level, told apart from the card", async () => {
    const $ = mount(`
      <div id="card" data-surface="raised" data-corner="1" class="p-4">
        <button id="ghost" data-surface="hover:up active:down" class="h-(--density-control) px-(--density-inset)">Cancel</button>
      </div>`);
    const ghost = $("ghost");
    expect.soft(color(ghost, "background-color").alpha, "at rest, no fill").toBe(0);
    expect.soft(visibleShadows(ghost), "at rest, no line nor shadow").toEqual([]);
    const card = { fill: css($("card"), "background-color"), shadow: css($("card"), "box-shadow") };
    await hover(ghost);
    const hovered = { fill: css(ghost, "background-color"), shadow: css(ghost, "box-shadow") };
    expect.soft(hovered, "hovered: its paint differs from the card's").not.toEqual(card);
    expect.soft(edgeLine(ghost), `hovered: its line (${hovered.shadow})`).not.toBeNull();
    // D8: 0.6 above the card, which is a level above the page: a raised surface's cast at 1.6.
    expect.soft(castOffset(ghost), `hovered: the cast shadow of 1.6 levels (${hovered.shadow})`).toBeCloseTo(SETTINGS.shadowDistance * (1 + SETTINGS.share), 2);
    try {
      await press(ghost);
      expect.soft(edgeLine(ghost), `pressed: its line (${css(ghost, "box-shadow")})`).not.toBeNull();
      expect(css(ghost, "background-color"), "pressed: a fill below the card's").not.toBe(card.fill);
    } finally {
      await release();
    }
  });

  // D8, and the composer's stepper (apps/demo/src/composer/): flat in a white
  // card can't get lighter, so its move up shows as the cast of a raised
  // surface at the level it reaches.
  test("flat hover:up active:down in a raised surface, the composer's stepper: hovered, it casts like a raised surface at its level; pressed, it sinks", async () => {
    const $ = mount(`
      <div id="column" data-surface="raised" data-corner="1" class="p-8">
        <button id="step" data-surface="flat hover:up active:down" data-corner="concentric" class="grid size-(--density-control) place-items-center">+</button>
      </div>`);
    const step = $("step");
    const resting = { fill: color(step, "background-color"), layers: visibleShadows(step) };
    expect.soft(tone(step), "at rest: white, its parent's tone").toBe(1);
    expect.soft(castOffset(step), `at rest: no cast shadow (${css(step, "box-shadow")})`).toBe(0);
    await hover(step);
    expect.soft(tone(step), "hovered: still white").toBe(1);
    expect.soft(number(step, "--_surface-z"), "hovered: 0.6 above the column").toBeCloseTo(1 + SETTINGS.share, 3);
    expect.soft(castOffset(step), `hovered: a raised surface's cast at 1.6 levels (${css(step, "box-shadow")})`).toBeCloseTo(SETTINGS.shadowDistance * (1 + SETTINGS.share), 2);
    expect.soft(visibleShadows(step).length, "hovered: its contact and cast shadows show").toBeGreaterThan(resting.layers.length);
    try {
      await press(step);
      expect.soft(castOffset(step), "pressed: below the column, no cast shadow").toBe(0);
      const pressed = color(step, "background-color");
      expect(resting.fill.l - pressed.l, `pressed: darker than at rest (${css(step, "background-color")})`).toBeGreaterThan(0.6 * SETTINGS.step - 0.002);
    } finally {
      await release();
    }
  });
});

// D11 and D14: a surface's ink is found on every frame for the fill painted
// then, and a move never takes the fill across the switch from where it
// rests: near the switch the tone moves less, while the level and its shadow
// still move. Each move is toggled by an attribute, so every one runs at once
// and its frames can be stepped through, at every dimmer and finely where each
// position meets the switch. switch.test.ts sweeps positions behind a prefix,
// still surfaces on moving ones and colored ones too.
describe("Interação, near the ink switch", () => {
  /** Every move from every position (the last five: a ghost), written whole so each gets its CSS. */
  const SURFACES = [
    "raised data-moving:up",
    "raised data-moving:up-2",
    "raised data-moving:up-3",
    "raised data-moving:down",
    "raised data-moving:down-2/100",
    "flat data-moving:up",
    "flat data-moving:up-2",
    "flat data-moving:up-3",
    "flat data-moving:down",
    "flat data-moving:down-2/100",
    "sunken data-moving:up",
    "sunken data-moving:up-2",
    "sunken data-moving:up-3",
    "sunken data-moving:down",
    "sunken data-moving:down-2/100",
    "data-moving:up",
    "data-moving:up-2",
    "data-moving:up-3",
    "data-moving:down",
    "data-moving:down-2/100",
  ];
  /** Both ends and every tenth, then half a point apart from 43 to 55, where raised (45.5), flat and a ghost (49.2) and sunken (53) sit at the switch. */
  const DIMMERS = [...Array.from({ length: 11 }, (_, index) => index * 10), ...Array.from({ length: 25 }, (_, index) => 43 + index * 0.5)];
  const FLOORS = { full: 4.5, muted: 3, faint: 2 } as const;
  /** How far apart the frames read are: a frame at 50fps. */
  const FRAME_MS = 20;

  test("text on a moving surface keeps 4.5:1, muted 3:1 and faint 2:1 on every frame, there and back, at every dimmer", () => {
    const worst = new Map<string, { ratio: number; at: string }>();
    const note = (key: string, ratio: number, at: string) => {
      if (ratio < (worst.get(key)?.ratio ?? Infinity)) worst.set(key, { ratio, at });
    };
    for (const dimmer of DIMMERS) {
      dim(dimmer);
      const $ = mount(
        SURFACES.map(
          (value, index) =>
            `<div id="surface-${index}" data-surface="${value}" class="p-2">Text <span id="muted-${index}" data-text="muted">muted</span> <span id="faint-${index}" data-text="faint">faint</span></div>`,
        ).join(""),
      );
      settle();
      const read = (when: string) => {
        const page = colorNow(document.body, "background-color");
        for (const [index, value] of SURFACES.entries()) {
          // What shows behind the text: the fill, over the page while a ghost's fades in.
          const fill = composite(colorNow($(`surface-${index}`), "background-color"), page);
          const inks = { full: colorNow($(`surface-${index}`)), muted: colorNow($(`muted-${index}`)), faint: colorNow($(`faint-${index}`)) };
          for (const kind of ["full", "muted", "faint"] as const) {
            note(`data-surface="${value}" ${kind}`, contrast(inks[kind], fill), `dimmer ${dimmer}, ${when}`);
          }
        }
      };
      /** Toggles every move and reads each frame of the transitions it starts, stepped through together, and where they land. */
      const move = (on: boolean, way: string) => {
        for (const index of SURFACES.keys()) $(`surface-${index}`).toggleAttribute("data-moving", on);
        // Reading the animations updates the style first, which starts the transitions.
        const running = document.getAnimations();
        for (let at = 0; at <= SETTINGS.motionMs; at += FRAME_MS) {
          for (const animation of running) animation.currentTime = at;
          read(`${way}, ${at}ms`);
        }
        settle();
        read(`${way}, landed`);
      };
      read("at rest");
      move(true, "moving");
      move(false, "back");
    }
    const under = [...worst].filter(([key, { ratio }]) => ratio < FLOORS[key.split(" ").at(-1) as keyof typeof FLOORS]);
    expect(under.map(([key, { ratio, at }]) => `${key}: ${ratio.toFixed(3)}:1 at ${at}`)).toEqual([]);
  });
});
