// API-DRAFT.md, "Casos que precisam funcionar" › "Interação" (a move, and a
// change of value behind a prefix, animate with surface-motion) and
// "Relativo ao contexto" (the text stays legible): D14. Text on a surface
// keeps 4.5:1, muted 3:1 and faint 2:1 on what shows behind it, on every frame
// of every change and where it lands, at every dimmer, and most of all where a
// fill meets the ink switch, the tone where black and white text have the same
// contrast and the ink changes side. Its ink is found on every frame for the
// fill painted then, so the two never disagree, and at rest it's on one side
// or the other, never a gray between.

import { describe, expect, test } from "vitest";
import { colorNow, composite, configure, contrast, dim, mount, SETTINGS, settle } from "./helpers.ts";
import "./fixtures/main.css";

/** The contrast each ink keeps at least. */
const FLOORS = { full: 4.5, muted: 3, faint: 2 } as const;
type Ink = keyof typeof FLOORS;

/** Frames read 10ms apart, there and back. */
const FRAME_MS = 10;

/** A surface at rest at a position, with the values that change it, each written whole so each prefixed token gets its CSS. */
interface Plan {
  /** Where the surface whose text is read rests, from the page: its switch. */
  rests: string;
  html: (id: string, color: string) => string;
  name: (color: string) => string;
}

/** Text in its three inks. */
const TEXTS = `Text <span data-text="muted">muted</span> <span data-text="faint">faint</span>`;

/** A surface that changes itself: a move (data-moving:) or a position behind a prefix (data-picked:). */
const changing = (value: string, rests: string): Plan => ({
  rests,
  html: (id, color) => `<div id="${id}" data-surface="${value}"${color} class="p-1" data-toggle="${value.includes("data-picked") ? "data-picked" : "data-moving"}">${TEXTS}</div>`,
  name: (color) => `data-surface="${value}"${color}`,
});

/** A still surface on a moving one. */
const still = (child: string, parent: string, rests: string): Plan => ({
  rests,
  html: (id, color) => `<div data-surface="${parent}"${color} class="p-1" data-toggle="data-moving"><div id="${id}" data-surface="${child}" class="p-1">${TEXTS}</div></div>`,
  name: (color) => `data-surface="${child}" in data-surface="${parent}"${color}`,
});

/** Every move from every position and from a ghost (which rests on its parent's level, as flat), every position behind a prefix, and still surfaces on moving ones. */
const PLANS: Plan[] = [
  changing("raised data-moving:up", "raised"),
  changing("raised data-moving:up-2", "raised"),
  changing("raised data-moving:up-3", "raised"),
  changing("raised data-moving:down", "raised"),
  changing("raised data-moving:down-2/100", "raised"),
  changing("raised-2 data-moving:up", "raised-2"),
  changing("raised-2 data-moving:up-2", "raised-2"),
  changing("raised-2 data-moving:up-3", "raised-2"),
  changing("raised-2 data-moving:down", "raised-2"),
  changing("raised-2 data-moving:down-2/100", "raised-2"),
  changing("flat data-moving:up", "flat"),
  changing("flat data-moving:up-2", "flat"),
  changing("flat data-moving:up-3", "flat"),
  changing("flat data-moving:down", "flat"),
  changing("flat data-moving:down-2/100", "flat"),
  changing("sunken data-moving:up", "sunken"),
  changing("sunken data-moving:up-2", "sunken"),
  changing("sunken data-moving:up-3", "sunken"),
  changing("sunken data-moving:down", "sunken"),
  changing("sunken data-moving:down-2/100", "sunken"),
  changing("data-moving:up", "flat"),
  changing("data-moving:up-2", "flat"),
  changing("data-moving:up-3", "flat"),
  changing("data-moving:down", "flat"),
  changing("data-moving:down-2/100", "flat"),
  changing("flat data-picked:raised", "flat"),
  changing("raised data-picked:sunken", "raised"),
  changing("data-picked:raised-2", "flat"),
  still("raised", "raised data-moving:up", "raised-2"),
  still("sunken", "raised data-moving:up", "flat"),
  still("raised", "raised data-moving:up-3", "raised-2"),
  still("sunken", "raised data-moving:up-3", "flat"),
  still("raised", "raised data-moving:down", "raised-2"),
  still("sunken", "raised data-moving:down", "flat"),
  still("raised", "raised data-moving:down-2/100", "raised-2"),
  still("sunken", "raised data-moving:down-2/100", "flat"),
  still("raised", "flat data-moving:up-3", "raised"),
  still("sunken", "flat data-moving:up-3", "sunken"),
  still("raised", "flat data-moving:down-2/100", "raised"),
  still("sunken", "flat data-moving:down-2/100", "sunken"),
  still("raised", "sunken data-moving:up-3", "flat"),
  still("sunken", "sunken data-moving:up-3", "sunken-2"),
  still("raised", "data-moving:up-3", "raised"),
  still("sunken", "data-moving:up-3", "sunken"),
];

/** Positions at rest, each with its own switch. */
const POSITIONS = ["raised-2", "raised", "flat", "sunken", "sunken-2"];

/** Colors at either end of what a fill's chroma does to its luminance, solid and as tints, and the red tint of the draft's field. */
const COLORS = ["accent", "yellow", "red-tint", "teal-tint"];

/** One surface whose text is read, the element whose change starts it, and how it's named in a failure. */
interface Case {
  surface: HTMLElement;
  toggle: (on: boolean) => void;
  name: string;
  rests: string;
}

const colorOf = (material: string | null) => (material ? ` data-color="${material}"` : "");

/** These plans in these materials (a data-color value, or null for the neutral), mounted at once. */
function mountCases(plans: Plan[], materials: (string | null)[]): Case[] {
  const planned = materials.flatMap((material) => plans.map((plan) => ({ plan, material })));
  const $ = mount(planned.map(({ plan, material }, index) => plan.html(`c${index}`, colorOf(material))).join(""));
  return planned.map(({ plan, material }, index) => {
    const surface = $(`c${index}`);
    const toggled = surface.closest<HTMLElement>("[data-toggle]")!;
    return { surface, toggle: (on) => toggled.toggleAttribute(toggled.dataset.toggle!, on), name: plan.name(colorOf(material)), rests: plan.rests };
  });
}

type Color = ReturnType<typeof colorNow>;

/** What shows behind an element: its fill over what shows behind its parent, down to the page. */
function backdrop(element: Element): Color {
  const fill = colorNow(element, "background-color");
  const parent = element.parentElement;
  if (!parent || element === document.body) return { ...fill, alpha: 1 };
  return fill.alpha >= 1 ? fill : composite(fill, backdrop(parent));
}

/** The worst contrast seen for each case and ink, and where. */
type Worst = Map<string, { ratio: number; at: string }>;

function note(worst: Worst, key: string, ratio: number, at: string): void {
  if (ratio < (worst.get(key)?.ratio ?? Infinity)) worst.set(key, { ratio, at });
}

/** Each case's inks on what shows behind it now. */
function read(cases: Case[], worst: Worst, at: string): void {
  for (const { surface, name } of cases) {
    const behind = backdrop(surface);
    note(worst, `${name} full`, contrast(colorNow(surface), behind), at);
    const [muted, faint] = surface.querySelectorAll(":scope > [data-text]");
    if (muted) note(worst, `${name} muted`, contrast(colorNow(muted), behind), at);
    if (faint) note(worst, `${name} faint`, contrast(colorNow(faint), behind), at);
  }
}

/** Starts every change at once and reads each frame of the transitions it starts, then where they land. */
function change(cases: Case[], on: boolean, worst: Worst, at: string): void {
  for (const one of cases) one.toggle(on);
  // Reading the animations updates the style first, which starts the transitions.
  const running = document.getAnimations();
  for (let ms = 0; ms <= SETTINGS.motionMs; ms += FRAME_MS) {
    for (const animation of running) animation.currentTime = ms;
    read(cases, worst, `${at}, ${on ? "on" : "off"} ${ms}ms`);
  }
  settle();
  read(cases, worst, `${at}, ${on ? "on" : "off"}, landed`);
}

/** At each dimmer, the cases `at` picks: at rest, every frame of each change there and back, and where it lands. */
function sweep(cases: Case[], dimmers: number[], at: (dimmer: number) => Case[] = () => cases, worst: Worst = new Map()): Worst {
  for (const dimmer of dimmers) {
    const picked = at(dimmer);
    if (!picked.length) continue;
    dim(dimmer);
    settle();
    read(picked, worst, `dimmer ${dimmer}, at rest`);
    change(picked, true, worst, `dimmer ${dimmer}`);
    change(picked, false, worst, `dimmer ${dimmer}`);
  }
  return worst;
}

/** What falls under its floor, worst first. */
function under(worst: Worst): string[] {
  return [...worst]
    .filter(([key, { ratio }]) => ratio < FLOORS[key.split(" ").at(-1) as Ink])
    .sort(([, one], [, other]) => one.ratio - other.ratio)
    .map(([key, { ratio, at }]) => `${key}: ${ratio.toFixed(3)}:1 at ${at}`);
}

/** Dimmers `step` apart within `half` of `at`. */
function around(at: number, half: number, step: number): number[] {
  const count = Math.round((2 * half) / step);
  return Array.from({ length: count + 1 }, (_, index) => Number((at - half + index * step).toFixed(7)));
}

interface Switch {
  material: string | null;
  position: string;
  dimmer: number;
}

/**
 * Where a surface at each position meets the switch at rest, in each
 * material: the dimmer where its ink changes side, read at every whole dimmer,
 * then found by halving, one surface at a time.
 */
function switches(materials: (string | null)[]): Switch[] {
  const planned = materials.flatMap((material) => POSITIONS.map((position) => ({ material, position })));
  const html = (index: number) => `<div id="s${index}" data-surface="${planned[index]!.position}"${colorOf(planned[index]!.material)}>Text</div>`;
  let $ = mount(planned.map((_, index) => html(index)).join(""));
  const sides = planned.map(() => [] as boolean[]);
  for (let dimmer = 0; dimmer <= 100; dimmer++) {
    dim(dimmer);
    settle();
    for (const [index, side] of sides.entries()) side.push(colorNow($(`s${index}`)).l > 0.5);
  }
  const found: Switch[] = [];
  for (const [index, side] of sides.entries()) {
    for (let dimmer = 1; dimmer <= 100; dimmer++) {
      if (side[dimmer] === side[dimmer - 1]) continue;
      $ = mount(html(index));
      let [low, high] = [dimmer - 1, dimmer];
      for (let step = 0; step < 24; step++) {
        const middle = (low + high) / 2;
        dim(middle);
        settle();
        if (colorNow($(`s${index}`)).l > 0.5 === side[dimmer - 1]) low = middle;
        else high = middle;
      }
      found.push({ ...planned[index]!, dimmer: (low + high) / 2 });
    }
  }
  return found;
}

/** The cases resting at each switch's position in its material, within `half` of it, `step` apart. */
function atSwitches(cases: Case[], found: Switch[], half: number, step: number): Map<number, Case[]> {
  const byDimmer = new Map<number, Case[]>();
  for (const { material, position, dimmer } of found) {
    const resting = cases.filter((one) => one.rests === position && one.name.endsWith(colorOf(material)));
    for (const at of around(dimmer, half, step)) byDimmer.set(at, [...(byDimmer.get(at) ?? []), ...resting]);
  }
  return byDimmer;
}

describe("D14, near the ink switch", () => {
  // M3: within 0.002 of each switch, 2e-5 apart, every surface at rest has
  // its ink on one side: black or white keep 4.58:1 there, a gray between
  // them nothing.
  test("at rest, a surface's ink is on one side of the switch or the other, never a gray between", { timeout: 120_000 }, () => {
    const worst: Worst = new Map();
    for (const hue of ["260", "99"]) {
      configure("--config-surface-hue", hue);
      for (const { material, position, dimmer } of switches(hue === "99" ? [null] : [null, ...COLORS])) {
        const $ = mount(`<div id="s" data-surface="${position}"${colorOf(material)} class="p-1">${TEXTS}</div>`);
        const one: Case = { surface: $("s"), toggle: () => {}, name: `data-surface="${position}"${colorOf(material)}, surface hue ${hue}`, rests: position };
        for (const at of around(dimmer, 0.002, 0.00002)) {
          dim(at);
          settle();
          read([one], worst, `dimmer ${at} (its switch at ${dimmer.toFixed(6)})`);
        }
      }
    }
    expect(under(worst)).toEqual([]);
  });

  // Every move from every position and from a ghost, every position behind a
  // prefix, and still surfaces on moving ones: all of them at every tenth
  // dimmer (at the default hue), and those resting at each switch's position
  // within 1 of it, 0.25 apart, and within 0.002 of it, 0.001 apart.
  for (const hue of ["260", "99"]) {
    test(`neutral surfaces at surface hue ${hue}: text keeps its floor on every frame of every change, there and back`, { timeout: 180_000 }, () => {
      configure("--config-surface-hue", hue);
      const found = switches([null]);
      const cases = mountCases(PLANS, [null]);
      const worst = sweep(cases, hue === "260" ? Array.from({ length: 11 }, (_, index) => index * 10) : []);
      for (const [half, step] of [
        [1, 0.25],
        [0.002, 0.001],
      ] as const) {
        const near = atSwitches(cases, found, half, step);
        sweep(cases, [...near.keys()].sort((one, other) => one - other), (dimmer) => near.get(dimmer)!, worst);
      }
      expect(under(worst)).toEqual([]);
    });
  }

  // Colors at either end of what chroma does to a fill's luminance: solid,
  // whose fills sit near the switch at many dimmers, and tinted, whose text
  // is the color's ink. All cases at both ends and in the middle, and those
  // resting at each switch within 0.002 of it, 0.002 apart.
  test("colored and tinted surfaces: text keeps its floor on every frame of every change, there and back", { timeout: 180_000 }, () => {
    const found = switches(COLORS);
    const cases = mountCases(PLANS, COLORS);
    const worst = sweep(cases, [0, 45, 50, 100]);
    const near = atSwitches(cases, found, 0.002, 0.002);
    sweep(cases, [...near.keys()].sort((one, other) => one - other), (dimmer) => near.get(dimmer)!, worst);
    expect(under(worst)).toEqual([]);
  });

  // The draft's own: a field with an error, focused with a value, whose text
  // is the red ink on the tint, and the soft destructive ghost (AGENTS.md),
  // hovered and pressed, toggled by the same move CSS as hover:up and
  // active:down. Every frame, at every other whole dimmer and every 0.1 from
  // 44 to 56, where they meet the switch.
  test("the draft's field with an error, focused with a value, and the soft destructive ghost, hovered and pressed: every frame", { timeout: 120_000 }, () => {
    const $ = mount(`
      <input id="field" data-surface="sunken focus:up" data-color="aria-invalid:red-tint" aria-invalid="true" value="hello@example" class="p-1">
      <button id="hovered" data-surface="data-moving:up" data-color="red-tint" class="p-1">${TEXTS}</button>
      <button id="pressed" data-surface="data-moving:down" data-color="red-tint" class="p-1">${TEXTS}</button>`);
    const cases: Case[] = [
      {
        surface: $("field"),
        toggle: (on) => (on ? $("field").focus() : $("field").blur()),
        name: 'the field, data-surface="sunken focus:up" data-color="aria-invalid:red-tint"',
        rests: "sunken",
      },
      ...(["hovered", "pressed"] as const).map((id) => ({
        surface: $(id),
        toggle: (on: boolean) => $(id).toggleAttribute("data-moving", on),
        name: `the soft destructive ghost, data-surface="hover:up active:down" data-color="red-tint", ${id}`,
        rests: "flat",
      })),
    ];
    const worst = sweep(cases, [...Array.from({ length: 51 }, (_, index) => index * 2), ...around(50, 6, 0.1)]);
    expect(under(worst)).toEqual([]);
  });
});
