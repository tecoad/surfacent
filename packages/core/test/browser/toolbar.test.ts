// The toolbar against the real pipeline, through its own code: the preview of
// a value the code doesn't have yet, whose CSS the dev server compiles
// (/__surfacent/css), and the lint's runtime half, which reads the page as it
// is: it marks what the build didn't see and warns about what the CSS can't.
//
// The Vite plugin gives CSS to every prefixed token written whole in this
// folder, comments included, so a token the build mustn't have is put
// together in code here.

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { checkPage } from "../../../tool/src/design/page-check.ts";
import { previewChanges, revertPreview } from "../../../tool/src/design/preview.ts";
import { composeComment } from "../../../tool/src/design/prompt.ts";
import { lintNotes, runtimeNotes } from "../../../tool/src/design/runtime-notes.ts";
import { dim, mount, NARROW, number, WIDE } from "./helpers.ts";
import "./fixtures/main.css";

/** Where a surface's position puts it, in levels: raised 1, flat 0, sunken −1. */
const position = (element: Element) => number(element, "--_surface-dz-rest");

/** Each style rule as text, those in blocks too. */
const cssOf = (rules: Iterable<CSSRule> = []): string =>
  Array.from(rules, (rule) => ("selectorText" in rule ? rule.cssText : cssOf((rule as CSSGroupingRule).cssRules))).join("\n").trim();

/** The CSS the toolbar added to the page for its previews, if any. */
const added = () => cssOf(document.head.querySelector<HTMLStyleElement>("style[data-surfacent-css]")?.sheet?.cssRules) || null;

describe("the toolbar's preview of a prefix the code doesn't have", () => {
  test("shows at once, its CSS compiled by the dev server, under its prefix's condition", async () => {
    const token = ["md", "sunken-3"].join(":");
    const $ = mount(`<div id="panel" data-surface="flat" class="p-4">Panel</div>`);
    const panel = $("panel");
    await page.viewport(WIDE, 600);
    previewChanges(panel, { surface: `flat ${token}` });
    try {
      await expect.poll(() => position(panel), { message: "from md: sunken-3" }).toBe(-3);
      await page.viewport(NARROW, 600);
      expect(position(panel), "below md: flat").toBe(0);
    } finally {
      revertPreview(panel);
    }
  });

  test("two situations at once: the one Tailwind applies last wins, as the build will have it (first: before aria-selected:)", async () => {
    const first = ["first", "sunken"].join(":");
    // The build has aria-selected:raised and md:sunken (written here), and nothing for `first`.
    const $ = mount(`
      <div id="tab" aria-selected="true" data-surface="flat aria-selected:raised" class="p-4">The first tab</div>
      <div id="other" aria-selected="true" data-surface="flat aria-selected:raised md:sunken" class="p-4">Another tab</div>`);
    const tab = $("tab");
    const other = $("other");
    await page.viewport(WIDE, 600);
    expect.soft(position(tab), "selected, before the preview").toBe(1);
    previewChanges(tab, { surface: `flat aria-selected:raised ${first}` });
    try {
      await expect.poll(() => added()?.includes(first), { message: "the preview's CSS came" }).toBe(true);
      expect.soft(position(tab), "selected and first: aria-selected: applies after first:").toBe(1);
      // The preview's CSS keeps to the previewed element: the rest of the page keeps the build's order.
      expect(position(other), "another tab, selected from md: md: applies after aria-selected:").toBe(-1);
    } finally {
      revertPreview(tab);
    }
  });

  test("Cancel leaves the page as it was: the CSS fetched for the preview goes, and it never reached another element", async () => {
    const token = ["md", "sunken-3"].join(":");
    const $ = mount(`
      <div id="a" data-surface="flat ${token}" class="p-4">Previewed</div>
      <div id="b" data-surface="flat ${token}" class="p-4">The same value, put together in code</div>`);
    const [a, b] = [$("a"), $("b")];
    await page.viewport(WIDE, 600);
    expect.soft([position(a), position(b)], "before: the build has no CSS for the token").toEqual([0, 0]);
    previewChanges(a, { surface: `raised ${token}` });
    try {
      await expect.poll(() => position(a), { message: "the preview shows" }).toBe(-3);
      expect.soft(position(b), "another element with the token, during the preview").toBe(0);
    } finally {
      revertPreview(a);
    }
    expect.soft(a.getAttribute("data-surface")).toBe(`flat ${token}`);
    expect.soft([position(a), position(b)], "after Cancel").toEqual([0, 0]);
    expect(added(), "the toolbar's CSS").toBeNull();
  });
});

describe("the lint's runtime half: the toolbar checks the page", () => {
  test("marks every element whose values the build didn't see: a token put together in code, a value passed in that isn't one", () => {
    const built = ["xl", "sunken"].join(":");
    const $ = mount(`
      <div id="built" class="p-4">Put together in code</div>
      <div id="typo" class="p-4">Passed in with a typo</div>
      <div id="fine" data-surface="flat md:sunken" data-text="caption-muted" class="p-4">Written whole</div>
      <div id="previewed" data-surface="flat" class="p-4">Previewed</div>`);
    $("built").setAttribute("data-surface", `flat ${built}`);
    $("typo").setAttribute("data-surface", ["ras", "ied"].join(""));
    // A token the toolbar's preview adds isn't the code's: there's nothing to fix yet.
    previewChanges($("previewed"), { surface: `flat ${built}` });
    try {
      const flagged = checkPage(document);
      expect.soft([...flagged.keys()].map((element) => element.id)).toEqual(["built", "typo"]);
      expect.soft(flagged.get($("built"))).toEqual([expect.stringContaining(`data-surface: "${built}" has no CSS on this page`)]);
      expect(flagged.get($("typo"))).toEqual([expect.stringContaining('Did you mean "raised"?')]);
    } finally {
      revertPreview($("previewed"));
    }
  });

  test("a prefixed token the build refused gets the lint's own message wherever the note shows, and only one it never saw is to write out", async () => {
    const typo = ["hovr", "raised"].join(":");
    const visited = ["visited", "accent"].join(":");
    const built = ["xl", "sunken"].join(":");
    const $ = mount(`
      <div id="typo" class="p-4">A prefix with a typo</div>
      <a id="link" href="#elsewhere" class="p-4">A link</a>
      <div id="built" class="p-4">Put together in code</div>`);
    $("typo").setAttribute("data-surface", `flat ${typo}`);
    $("link").setAttribute("data-color", `neutral ${visited}`);
    $("built").setAttribute("data-surface", `flat ${built}`);
    const unknown = `data-surface: "hovr" in "${typo}" isn't a Tailwind variant or one of this project's. Did you mean "hover"?`;
    const never = `data-color: "${visited}" never applies: browsers take only a link's colors from :visited`;
    // The page's marks and the hover label (what the lint would say about the element), once the dev server answered.
    await expect.poll(() => checkPage(document).get($("typo")), { message: "the marks" }).toEqual([unknown]);
    expect.soft(lintNotes($("link")), "the label on the link").toEqual([expect.stringContaining(never)]);
    // The picker, and the agent's prompt, for the value a change leaves.
    expect.soft(runtimeNotes($("typo"), ["surface"], { surface: `sunken ${typo}` }), "the picker").toEqual([unknown]);
    const prompt = composeComment({ comment: "", selector: "#typo", aspects: { surface: `sunken ${typo}` } });
    expect.soft(prompt.split("\n"), "the prompt").toEqual([`Set data-surface="sunken ${typo}".`, unknown]);
    // Written out already: nothing tells to write it out.
    for (const id of ["typo", "link"]) expect.soft(lintNotes($(id)).join(" "), id).not.toContain("Write it out");
    // The build compiles a token it never saw: that one is put together in code.
    await expect
      .poll(() => lintNotes($("built")), { message: "a token the build never saw" })
      .toEqual([expect.stringMatching(new RegExp(`^data-surface: "${built}" has no CSS on this page, so it does nothing\\. .*it didn't find this one.*Write it out in the attribute`))]);
  });

  test("a token the lint warns about though the build gives it CSS (a negated :visited) is marked too, with the lint's warning", async () => {
    // Written whole here, so the build has its CSS; the attribute is set as the page runs.
    const token = "not-visited:raised-3";
    const $ = mount(`<a id="link" href="#elsewhere" class="p-4">A link</a>`);
    $("link").setAttribute("data-surface", `flat ${token}`);
    expect.soft(position($("link")), "its CSS applies everywhere, as the warning says").toBe(3);
    const warning = `data-surface: "${token}" is the same as "raised-3", with no prefix: browsers take only a link's colors from :visited, and attributes work through variables, so to them no link is visited.`;
    await expect.poll(() => checkPage(document).get($("link")), { message: "the marks" }).toEqual([warning]);
    expect(runtimeNotes($("link"), ["surface"]), "the picker").toEqual([warning]);
  });
});

describe("a surface on a background a class paints (the toolbar warns)", () => {
  test("on <body>: a background class there covers the ground every surface is measured from", () => {
    const $ = mount(`<article id="card" data-surface="raised" class="p-4">A card</article>`);
    const card = $("card");
    expect.soft(runtimeNotes(card, ["surface"]), "on the ground surfacent paints").toEqual([]);
    document.body.classList.add("bg-gray-950");
    try {
      expect(runtimeNotes(card, ["surface"])).toEqual([expect.stringMatching(/^It sits on <body class="[^"]*\bbg-gray-950\b/)]);
    } finally {
      document.body.classList.remove("bg-gray-950");
    }
  });

  test("on <body> on its way to another ground (a new dimmer): still the ground", () => {
    const $ = mount(`<article id="card" data-surface="raised" class="p-4">A card</article>`);
    // <body> eases to the new ground over surface-motion: what it shows now is neither tone.
    dim(0);
    expect(document.body.getAnimations().length, "the ground eases").toBeGreaterThan(0);
    expect(runtimeNotes($("card"), ["surface"])).toEqual([]);
  });

  test("on <html>: what shows behind a <body> without a background", () => {
    const $ = mount(`<article id="card" data-surface="raised" class="p-4">A card</article>`);
    const card = $("card");
    const html = document.documentElement;
    html.classList.add("bg-gray-950");
    try {
      expect.soft(runtimeNotes(card, ["surface"]), "the ground on <body> covers it").toEqual([]);
      document.body.classList.add("bg-transparent");
      expect(runtimeNotes(card, ["surface"])).toEqual([expect.stringMatching(/^It sits on <html class="[^"]*\bbg-gray-950\b/)]);
    } finally {
      html.classList.remove("bg-gray-950");
      document.body.classList.remove("bg-transparent");
    }
  });
});
