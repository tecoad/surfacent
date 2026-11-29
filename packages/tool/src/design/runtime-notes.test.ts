import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { previewChanges, revertPreview } from "./preview";
import { lintNotes, runtimeNotes } from "./runtime-notes";

/** The page's CSS: the words at rest, and the one prefixed token the code has. */
const PAGE = `@layer base {
  [data-surface~="flat"] { --_surface-position: 1; }
  [data-surface~="raised"] { --_surface-position: 1; }
  @media (width >= 48rem) { [data-surface~="md:sunken"] { --_surface-position: 1; } }
}`;

function page(html: string, css = PAGE) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  document.body.innerHTML = html;
  return document.getElementById("it")!;
}

/** The dev server's /__surfacent/css: it compiles every token but those in `refused`, which get the lint's message, and warns about those in `warned`. */
function devServer(refused: Record<string, string> = {}, warned: Record<string, string> = {}) {
  const fetch = vi.fn(async (url: string) => {
    const token = new URL(url, "http://localhost").searchParams.get("token")!;
    const message = refused[token];
    const warnings = warned[token] ? [{ token, message: warned[token] }] : [];
    const body = message ? { error: message } : { css: `[data-surface~="${token}"] { --_surface-position: 1; }`, problems: [], warnings };
    return new Response(JSON.stringify(body), { status: message ? 400 : 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

/** What the lint says about a prefix with a typo, as the dev server answers it. */
const TYPO = 'data-surface: "hovr" in "hovr:raised" isn\'t a Tailwind variant or one of this project\'s. Did you mean "hover"?';
/** The note for a token without CSS while the toolbar can't tell why. */
const EITHER = /^data-surface: "hovr:raised" and "lg:raised" have no CSS on this page, so they do nothing\. Either the build \(surfacent\/vite\) didn't find them, .* or it refused them: `npx surfacent lint` says which\.$/;

beforeEach(() => {
  devServer();
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("a prefixed token the build didn't see", () => {
  it("is flagged when the page has no CSS for it and the dev server compiles it, with the value to write", async () => {
    const element = page(`<div id="it" data-surface="flat md:sunken lg:raised"></div>`);
    await vi.waitFor(() =>
      expect(runtimeNotes(element, ["surface"])).toEqual([
        expect.stringMatching(
          /^data-surface: "lg:raised" has no CSS on this page, so it does nothing\. .*it didn't find this one: .* Write it out in the attribute: data-surface="flat md:sunken lg:raised"\.$/,
        ),
      ]),
    );
  });

  it("isn't a token the change adds: the code doesn't have it yet", () => {
    const element = page(`<div id="it" data-surface="flat"></div>`);
    previewChanges(element, { surface: "flat lg:raised" });
    expect(runtimeNotes(element, ["surface"], { surface: "flat lg:raised" })).toEqual([]);
    revertPreview(element);
  });

  it("isn't flagged when the page's CSS can't be read", () => {
    const element = page(`<div id="it" data-surface="flat lg:raised"></div>`, "");
    expect(runtimeNotes(element, ["surface"])).toEqual([]);
  });

  it("is checked in the value the change leaves", () => {
    const element = page(`<div id="it" data-surface="flat lg:raised"></div>`);
    expect(runtimeNotes(element, ["surface"], { surface: "raised" })).toEqual([]);
    expect(runtimeNotes(element, ["surface"], { surface: "sunken lg:raised" })).toEqual([expect.stringContaining('"lg:raised" has no CSS')]);
  });
});

describe("a prefixed token the build refused", () => {
  // Each test asks a dev server of its own.
  beforeEach(() => {
    vi.resetModules();
  });

  it("gets the lint's own message, as the dev server answers it, and isn't one to write out", async () => {
    const fetch = devServer({ "hovr:raised": TYPO });
    const notes = await import("./runtime-notes");
    const { onVerdict } = await import("./token-css");
    const heard = vi.fn();
    onVerdict(heard);
    const element = page(`<div id="it" data-surface="flat hovr:raised lg:raised"></div>`);
    // Before the answers: it's one or the other.
    expect(notes.runtimeNotes(element, ["surface"])).toEqual([expect.stringMatching(EITHER)]);
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(2));
    const [refused, unseen, ...more] = notes.runtimeNotes(element, ["surface"]);
    expect(refused).toBe(TYPO);
    expect(unseen).toMatch(/^data-surface: "lg:raised" has no CSS on this page, so it does nothing\. .*it didn't find this one: .*Write it out/);
    expect(more).toEqual([]);
    // The page's marks and the hover label say the same, and the change's value too.
    expect(notes.lintNotes(element)).toEqual([refused, unseen]);
    expect(notes.runtimeNotes(element, ["surface"], { surface: "sunken hovr:raised" })).toEqual([TYPO]);
    // Asked once for each token, however often it's read.
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("says it's one or the other without a dev server to ask", async () => {
    const fetch = vi.fn(async () => new Response("<!doctype html><title>App</title>", { headers: { "Content-Type": "text/html" } }));
    vi.stubGlobal("fetch", fetch);
    const { runtimeNotes: notes } = await import("./runtime-notes");
    const element = page(`<div id="it" data-surface="flat hovr:raised lg:raised"></div>`);
    expect(notes(element, ["surface"])).toEqual([expect.stringMatching(EITHER)]);
    // Both asked at once, then the settings, which no dev server answers either; after that nothing more is asked.
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(notes(element, ["surface"])).toEqual([expect.stringMatching(EITHER)]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("says to restart a dev server from before an update, for the toolbar's new tokens too", async () => {
    // surfacent/vite from before an update: the settings, and no route for tokens' CSS.
    const fetch = vi.fn(async (url: string) =>
      url.startsWith("/__surfacent/settings")
        ? new Response(JSON.stringify({ file: "src/index.css", options: {} }), { headers: { "Content-Type": "application/json" } })
        : new Response("<!doctype html><title>App</title>", { headers: { "Content-Type": "text/html" } }),
    );
    vi.stubGlobal("fetch", fetch);
    const notes = await import("./runtime-notes");
    const { onVerdict } = await import("./token-css");
    const heard = vi.fn();
    onVerdict(heard);
    const element = page(`<div id="it" data-surface="flat lg:raised"></div>`);
    // Before it's found out, as without a dev server.
    expect(notes.runtimeNotes(element, ["surface"])).toEqual([expect.stringContaining('"lg:raised" has no CSS')]);
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(1));
    const restart = (tokens: string) =>
      `data-surface: ${tokens} The dev server started before surfacent was updated, so it doesn't write ${tokens.includes(" and ") ? "them" : "it"}: restart it.`;
    expect(notes.runtimeNotes(element, ["surface"])).toEqual([restart('"lg:raised" has no CSS on this page, so it does nothing.')]);
    // A token the toolbar adds gets no CSS from it either.
    expect(notes.runtimeNotes(element, ["surface"], { surface: "flat lg:raised hover:up" })).toEqual([
      restart('"lg:raised" and "hover:up" have no CSS on this page, so they do nothing.'),
    ]);
    expect(notes.runtimeNotes(element, ["surface"], { surface: "raised md:sunken" })).toEqual([]);
    expect(notes.lintNotes(element)).toEqual([restart('"lg:raised" has no CSS on this page, so it does nothing.')]);
  });
});

describe("a prefixed token the lint warns about, though the build gives it CSS", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("gets the lint's warning, as the dev server answers it, wherever the note shows", async () => {
    const warning =
      'data-surface: "not-visited:raised" is the same as "raised", with no prefix: browsers take only a link\'s colors from :visited, and attributes work through variables, so to them no link is visited.';
    const fetch = devServer({}, { "not-visited:raised": warning });
    const notes = await import("./runtime-notes");
    const { onVerdict } = await import("./token-css");
    const heard = vi.fn();
    onVerdict(heard);
    const css = PAGE.replace(/\n\}$/, '\n  [data-surface~="not-visited:raised"] { --_surface-position: 1; }\n}');
    const element = page(`<a id="it" href="#" data-surface="flat md:sunken not-visited:raised"></a>`, css);
    // Until the dev server answers, nothing is known against it.
    expect(notes.lintNotes(element)).toEqual([]);
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(2));
    // The page's marks and the hover label, the picker and the prompt.
    expect(notes.lintNotes(element)).toEqual([warning]);
    expect(notes.runtimeNotes(element, ["surface"])).toEqual([warning]);
    expect(notes.runtimeNotes(element, ["surface"], { surface: "flat md:sunken" })).toEqual([]);
    // Asked once for each token, however often it's read.
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("a value the lint didn't read", () => {
  it("is flagged as the lint would", () => {
    const element = page(`<div id="it" data-surface="rasied"></div>`);
    expect(runtimeNotes(element, ["surface"])).toEqual([expect.stringContaining('Did you mean "raised"?')]);
  });

  it("is flagged in the value a change leaves too", () => {
    const element = page(`<div id="it" data-surface="flat md:sunken"></div>`);
    expect(runtimeNotes(element, ["surface"], { surface: "sunken md:sunken" })).toEqual([
      'data-surface: "md:sunken" repeats the value at rest, so it changes nothing: remove it.',
    ]);
  });
});

describe("a background between a surface and what it's measured from", () => {
  it("is flagged on an ancestor that paints one without the attribute", () => {
    const element = page(`
      <main data-surface="raised">
        <aside class="w-64 bg-gray-900" style="background-color: rgb(17, 24, 39)"><div id="it" data-surface="raised"></div></aside>
      </main>`);
    const [note, ...more] = runtimeNotes(element, ["surface"]);
    expect(more).toEqual([]);
    expect(note).toContain('It sits in <aside class="w-64 bg-gray-900">, which paints a background of its own but has no data-surface');
    expect(note).toContain("measured from <main>");
  });

  it("is measured from the page when no surface is around", () => {
    const element = page(`<aside style="background-color: rgb(17, 24, 39)"><div id="it"></div></aside>`);
    expect(runtimeNotes(element, ["surface"], { surface: "raised" })).toEqual([expect.stringContaining("measured from the page")]);
  });

  it("isn't flagged when the nearest painted ancestor is a surface, or nothing is painted", () => {
    expect(
      runtimeNotes(page(`<aside data-surface="sunken" style="background-color: red"><div id="it" data-surface="raised"></div></aside>`), ["surface"]),
    ).toEqual([]);
    expect(runtimeNotes(page(`<aside style="background-color: transparent"><div id="it" data-surface="raised"></div></aside>`), ["surface"])).toEqual(
      [],
    );
  });

  it("only concerns an attribute that paints a background, and an element that has it", () => {
    const element = page(`<aside style="background-color: rgb(17, 24, 39)"><p id="it" data-color="red"></p></aside>`);
    expect(runtimeNotes(element, ["color", "surface"])).toEqual([]);
  });
});

describe("what the toolbar marks on the page", () => {
  it("is what the lint would say about each attribute, in the registry's order", () => {
    const element = page(`<div id="it" data-color="blu" data-surface="flat lg:raised"></div>`);
    expect(lintNotes(element)).toEqual([expect.stringContaining('data-surface: "lg:raised" has no CSS'), expect.stringContaining('data-color: "blu"')]);
  });

  it("is nothing for values the build saw whole, nor for what a preview adds", () => {
    const element = page(`<div id="it" data-surface="flat md:sunken"></div>`);
    expect(lintNotes(element)).toEqual([]);
    previewChanges(element, { surface: "flat md:sunken lg:raised" });
    expect(lintNotes(element)).toEqual([]);
    revertPreview(element);
  });

  it("leaves out the background around the element: that's for the element opened", () => {
    const element = page(`<aside style="background-color: rgb(17, 24, 39)"><div id="it" data-surface="raised"></div></aside>`);
    expect(lintNotes(element)).toEqual([]);
  });
});
