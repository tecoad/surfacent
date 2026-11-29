import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPage, watchPage } from "./page-check";

/** The page's CSS: the words at rest, and the one prefixed token the code has. */
const PAGE = `@layer base {
  [data-surface~="flat"] { --_surface-position: 1; }
  [data-surface~="raised"] { --_surface-position: 1; }
  @media (width >= 48rem) { [data-surface~="md:sunken"] { --_surface-position: 1; } }
}`;

/** Lets the mutation observers hear what changed. */
const heard = async () => {
  for (let round = 0; round < 3; round++) await Promise.resolve();
};

beforeEach(() => {
  // No dev server answers: nothing tells why a token has no CSS.
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
  const style = document.createElement("style");
  style.textContent = PAGE;
  document.head.append(style);
  document.body.innerHTML = `
    <div id="fine" data-surface="flat md:sunken"></div>
    <div id="built" data-surface="flat lg:raised"></div>
    <div id="typo" data-surface="rasied"></div>
    <p id="plain">No attribute</p>`;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("checking the page", () => {
  it("finds every element the lint would have a problem with, in document order, with what it would say", () => {
    const flagged = checkPage(document);
    expect([...flagged.keys()].map((element) => element.id)).toEqual(["built", "typo"]);
    expect(flagged.get(document.getElementById("built")!)).toEqual([expect.stringContaining('"lg:raised" has no CSS')]);
    expect(flagged.get(document.getElementById("typo")!)).toEqual([expect.stringContaining('Did you mean "raised"?')]);
  });

  it("leaves the toolbar's own elements alone", () => {
    const portal = document.createElement("div");
    portal.setAttribute("data-surfacent-portal", "");
    portal.innerHTML = `<div data-surface="flat lg:raised"></div>`;
    document.body.append(portal);
    expect([...checkPage(document).keys()].map((element) => element.id)).toEqual(["built", "typo"]);
  });

  it("checks at once, then once for each burst of changes, until it stops", async () => {
    vi.useFakeTimers();
    const checks: string[][] = [];
    const stop = watchPage(document, (flagged) => checks.push([...flagged.keys()].map((element) => element.id)));
    expect(checks).toEqual([["built", "typo"]]);
    document.getElementById("typo")!.setAttribute("data-surface", "raised");
    const added = document.createElement("div");
    added.id = "added";
    added.setAttribute("data-color", "blu");
    document.body.append(added);
    await heard();
    expect(checks).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(checks).toEqual([["built", "typo"], ["built", "added"]]);
    stop();
    document.getElementById("built")!.remove();
    await heard();
    vi.advanceTimersByTime(1000);
    expect(checks).toHaveLength(2);
  });

  it("isn't stirred by changes that can't change what it finds", async () => {
    vi.useFakeTimers();
    let checks = 0;
    const stop = watchPage(document, () => checks++);
    document.getElementById("plain")!.textContent = "Other words";
    document.getElementById("plain")!.setAttribute("class", "p-4");
    await heard();
    vi.advanceTimersByTime(1000);
    expect(checks).toBe(1);
    stop();
  });
});

describe("the dev server's word on a token without CSS", () => {
  // A dev server of its own, asked afresh.
  beforeEach(() => {
    vi.resetModules();
  });

  it("checks the page again when it comes: the build refused the token, and the mark says what the lint says", async () => {
    vi.useFakeTimers();
    const typo = 'data-surface: "hovr" in "hovr:raised" isn\'t a Tailwind variant or one of this project\'s. Did you mean "hover"?';
    let answer!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    const { watchPage: watch } = await import("./page-check");
    const built = document.getElementById("built")!;
    built.setAttribute("data-surface", "flat hovr:raised");
    const checks: string[][] = [];
    const stop = watch(document, (flagged) => checks.push(flagged.get(built) ?? []));
    expect(checks).toEqual([[expect.stringMatching(/^data-surface: "hovr:raised" has no CSS on this page, so it does nothing\. Either the build/)]]);
    answer(new Response(JSON.stringify({ error: typo }), { status: 400, headers: { "Content-Type": "application/json" } }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(checks.slice(1)).toEqual([[typo]]);
    stop();
  });
});
