import { getAspect } from "surfacent-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const surface = getAspect("surface")!;

/** The page's CSS as the plugins write it: the words at rest, and the prefixed tokens the code has. */
const PAGE = `
@layer theme, base, components, utilities;
@layer base {
  [data-surface~="flat"] { --_surface-position: 1; }
  [data-surface~="raised"] { --_surface-position: 1; }
  @media (width >= 48rem) { [data-surface~="md:sunken"] { --_surface-position: 1; } }
  [data-surface~="aria-[label=\\"x\\"]:raised"] { --_surface-position: 1; }
}`;

/** What the dev server answers for md:sunken and lg:raised: one block, in Tailwind's order. */
const ANSWER = `@layer base {
  @media (width >= 48rem) {
    [data-surface~="md:sunken"] { --_surface-dz-rest: -1; }
  }
  @media (width >= 64rem) {
    [data-surface~="lg:raised"] { --_surface-dz-rest: 1; }
  }
}
`;

/** The previewed elements a piece of CSS is for, as the preview names them. */
const SCOPE = '[data-design-preview~="surface"][data-surface="flat md:sunken lg:raised"]';

function addStyle(css: string) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  return style;
}

/** An element in the scope. */
function previewed(value: string) {
  const element = document.createElement("div");
  element.setAttribute("data-design-preview", "surface");
  element.setAttribute("data-surface", value);
  document.body.append(element);
  return element;
}

/** Each style rule as text, those in blocks too. */
const cssOf = (rules: Iterable<CSSRule> = []): string =>
  Array.from(rules, (rule) => ("selectorText" in rule ? rule.cssText : cssOf((rule as CSSGroupingRule).cssRules))).join("\n").trim();

/** The rules the toolbar added to the page, as text, without the blocks it leaves empty: null for none. */
const own = () => cssOf(document.head.querySelector<HTMLStyleElement>("style[data-surfacent-css]")?.sheet?.cssRules) || null;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  // Each test starts with nothing asked yet.
  vi.resetModules();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the page's CSS", () => {
  it("tells which prefixed tokens have a rule, in any layer or at-rule", async () => {
    const { hasTokenCss } = await import("./token-css");
    addStyle(PAGE);
    expect(hasTokenCss(document, surface, "md:sunken")).toBe(true);
    expect(hasTokenCss(document, surface, 'aria-[label="x"]:raised')).toBe(true);
    expect(hasTokenCss(document, surface, "lg:sunken")).toBe(false);
  });

  it("reads a stylesheet again once its rules change", async () => {
    const { hasTokenCss } = await import("./token-css");
    const style = addStyle(PAGE);
    expect(hasTokenCss(document, surface, "lg:raised")).toBe(false);
    style.sheet!.insertRule('[data-surface~="lg:raised"] { --_surface-position: 1; }', style.sheet!.cssRules.length);
    expect(hasTokenCss(document, surface, "lg:raised")).toBe(true);
    addStyle('[data-surface~="xl:raised"] { --_surface-position: 1; }');
    expect(hasTokenCss(document, surface, "xl:raised")).toBe(true);
  });

  it("can't tell without the aspect's words at rest in a stylesheet it can read", async () => {
    const { hasTokenCss } = await import("./token-css");
    addStyle('[data-color~="red"] { color: red; }');
    expect(hasTokenCss(document, surface, "md:sunken")).toBeNull();
  });
});

describe("asking the dev server", () => {
  it("asks for every prefixed token of a value that lacks one, in one call, so they keep Tailwind's order", async () => {
    const { ensureTokenCss, hasTokenCss } = await import("./token-css");
    addStyle(PAGE);
    const fetch = vi.fn(async () => json({ css: ANSWER, problems: [] }));
    vi.stubGlobal("fetch", fetch);
    previewed("flat md:sunken lg:raised");
    ensureTokenCss(document, surface, "flat md:sunken lg:raised", SCOPE);
    await vi.waitFor(() => expect(own()).not.toBeNull());
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]).toEqual([
      "/__surfacent/css?aspect=surface&token=lg%3Araised&token=md%3Asunken",
      { headers: { Accept: "application/json" } },
    ]);
    expect(document.head.lastElementChild!.hasAttribute("data-surfacent-css")).toBe(true);
    // What the toolbar adds isn't the page's: the build still hasn't seen the token.
    expect(hasTokenCss(document, surface, "lg:raised")).toBe(false);
  });

  it("keeps that CSS to the elements in the scope, as specific as the page's", async () => {
    const { ensureTokenCss } = await import("./token-css");
    addStyle(PAGE);
    vi.stubGlobal("fetch", vi.fn(async () => json({ css: ANSWER, problems: [] })));
    previewed("flat md:sunken lg:raised");
    ensureTokenCss(document, surface, "flat md:sunken lg:raised", SCOPE);
    await vi.waitFor(() => expect(own()).not.toBeNull());
    const css = own()!;
    expect(css).toContain(`[data-surface~="md:sunken"]:where(${SCOPE}) { --_surface-dz-rest: -1; }`);
    expect(css).toContain(`[data-surface~="lg:raised"]:where(${SCOPE}) { --_surface-dz-rest: 1; }`);
    expect(css.indexOf("md:sunken")).toBeLessThan(css.indexOf("lg:raised"));
  });

  it("asks nothing for a value whose prefixed tokens the page has, nor for one without any", async () => {
    const { ensureTokenCss } = await import("./token-css");
    addStyle(PAGE);
    const fetch = vi.fn(async () => json({ css: ANSWER, problems: [] }));
    vi.stubGlobal("fetch", fetch);
    ensureTokenCss(document, surface, "raised md:sunken", '[data-surface="raised md:sunken"]');
    ensureTokenCss(document, surface, "raised", '[data-surface="raised"]');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch).not.toHaveBeenCalled();
    expect(own()).toBeNull();
  });

  it("asks once for the same tokens, whatever the value at rest", async () => {
    const { ensureTokenCss } = await import("./token-css");
    addStyle(PAGE);
    const fetch = vi.fn(async () => json({ css: ANSWER, problems: [] }));
    vi.stubGlobal("fetch", fetch);
    const other = '[data-design-preview~="surface"][data-surface="raised lg:raised md:sunken"]';
    previewed("flat md:sunken lg:raised");
    previewed("raised lg:raised md:sunken");
    ensureTokenCss(document, surface, "flat md:sunken lg:raised", SCOPE);
    ensureTokenCss(document, surface, "raised lg:raised md:sunken", other);
    await vi.waitFor(() => expect(own() ?? "").toContain(`:where(${other})`));
    expect(own()).toContain(`:where(${SCOPE})`);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("adds what compiles when a token doesn't, and asks no more for tokens none of which compiles", async () => {
    const { ensureTokenCss } = await import("./token-css");
    addStyle(PAGE);
    const fetch = vi.fn(async (url: string) =>
      url.includes("lg")
        ? json({ css: '@layer base { [data-surface~="lg:raised"] { --_surface-dz-rest: 1; } }', problems: [{ token: "hovr:raised", message: "Unknown" }] })
        : json({ error: 'Unknown prefix "hovr". Did you mean "hover"?' }, 400),
    );
    vi.stubGlobal("fetch", fetch);
    previewed("flat hovr:raised");
    ensureTokenCss(document, surface, "flat hovr:raised", '[data-surface="flat hovr:raised"]');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(own()).toBeNull();
    ensureTokenCss(document, surface, "flat hovr:raised", '[data-surface="flat hovr:raised"]');
    expect(fetch).toHaveBeenCalledTimes(1);
    previewed("flat hovr:raised lg:raised");
    ensureTokenCss(document, surface, "flat hovr:raised lg:raised", '[data-surface="flat hovr:raised lg:raised"]');
    await vi.waitFor(() => expect(own() ?? "").toContain('[data-surface~="lg:raised"]:where('));
  });

  it("stops asking, quietly, when no dev server answers", async () => {
    const { devServerStale, ensureTokenCss, onVerdict } = await import("./token-css");
    addStyle(PAGE);
    // A server without the routes falls back to the app's page.
    const fetch = vi.fn(async (_url: string) => new Response("<!doctype html><title>App</title>", { headers: { "Content-Type": "text/html" } }));
    vi.stubGlobal("fetch", fetch);
    const heard = vi.fn();
    onVerdict(heard);
    previewed("lg:raised");
    ensureTokenCss(document, surface, "lg:raised", '[data-surface="lg:raised"]');
    // The route, then the settings, to tell an older dev server from none.
    await vi.waitFor(() => expect(fetch.mock.calls.map(([url]) => url.split("?")[0])).toEqual(["/__surfacent/css", "/__surfacent/settings"]));
    await new Promise((resolve) => setTimeout(resolve, 0));
    ensureTokenCss(document, surface, "xl:raised", '[data-surface="lg:raised"]');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(own()).toBeNull();
    expect(devServerStale()).toBe(false);
    expect(heard).not.toHaveBeenCalled();
  });

  it("tells a dev server from before an update: it serves the settings, not tokens' CSS", async () => {
    const { devServerStale, ensureTokenCss, onVerdict, verdictCount } = await import("./token-css");
    addStyle(PAGE);
    const fetch = vi.fn(async (url: string) =>
      url.startsWith("/__surfacent/settings")
        ? json({ file: "src/index.css", options: {} })
        : new Response("<!doctype html><title>App</title>", { headers: { "Content-Type": "text/html" } }),
    );
    vi.stubGlobal("fetch", fetch);
    const heard = vi.fn();
    onVerdict(heard);
    previewed("flat md:sunken lg:raised");
    // Two questions in flight: the settings are asked once.
    ensureTokenCss(document, surface, "flat md:sunken lg:raised", SCOPE);
    ensureTokenCss(document, surface, "xl:raised", '[data-surface="xl:raised"]');
    expect(devServerStale()).toBe(false);
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(1));
    expect(devServerStale()).toBe(true);
    expect(verdictCount()).toBe(1);
    expect(fetch.mock.calls.filter(([url]) => url.startsWith("/__surfacent/settings"))).toHaveLength(1);
    expect(own()).toBeNull();
  });

  it("asks again after the connection fails: the dev server may be restarting", async () => {
    const { ensureTokenCss } = await import("./token-css");
    addStyle(PAGE);
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockImplementation(async () => json({ css: ANSWER, problems: [] }));
    vi.stubGlobal("fetch", fetch);
    previewed("flat md:sunken lg:raised");
    ensureTokenCss(document, surface, "flat md:sunken lg:raised", SCOPE);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(own()).toBeNull();
    // Another token, then the same one: the server is asked for both.
    ensureTokenCss(document, surface, "xl:raised", '[data-surface="xl:raised"]');
    ensureTokenCss(document, surface, "flat md:sunken lg:raised", SCOPE);
    await vi.waitFor(() => expect(own() ?? "").toContain(`:where(${SCOPE})`));
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});

describe("why the page has no CSS for a token the code has", () => {
  const typo = 'data-surface: "hovr" in "hovr:raised" isn\'t a Tailwind variant or one of this project\'s. Did you mean "hover"?';

  it("is the lint's message when the build refuses it, and nothing when it compiles it, which the dev server answers once", async () => {
    const { onVerdict, tokenRefusal, verdictCount } = await import("./token-css");
    const fetch = vi.fn(async (url: string) =>
      url.includes("hovr") ? json({ error: typo }, 400) : json({ css: '@layer base { [data-surface~="lg:raised"] { --_surface-dz-rest: 1; } }', problems: [] }),
    );
    vi.stubGlobal("fetch", fetch);
    const heard = vi.fn();
    onVerdict(heard);
    expect(tokenRefusal(surface, "hovr:raised")).toBeUndefined();
    expect(tokenRefusal(surface, "lg:raised")).toBeUndefined();
    expect(tokenRefusal(surface, "hovr:raised")).toBeUndefined();
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(2));
    expect(tokenRefusal(surface, "hovr:raised")).toBe(typo);
    expect(tokenRefusal(surface, "lg:raised")).toBeNull();
    expect(verdictCount()).toBe(2);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/__surfacent/css?aspect=surface&token=hovr%3Araised",
      "/__surfacent/css?aspect=surface&token=lg%3Araised",
    ]);
  });

  it("shares the answer with a preview of the same token", async () => {
    const { ensureTokenCss, tokenRefusal } = await import("./token-css");
    addStyle(PAGE);
    const fetch = vi.fn(async () => json({ css: '@layer base { @media (width >= 64rem) { [data-surface~="lg:raised"] { --_surface-dz-rest: 1; } } }', problems: [] }));
    vi.stubGlobal("fetch", fetch);
    previewed("flat lg:raised");
    ensureTokenCss(document, surface, "flat lg:raised", '[data-surface="flat lg:raised"]');
    expect(tokenRefusal(surface, "lg:raised")).toBeUndefined();
    await vi.waitFor(() => expect(tokenRefusal(surface, "lg:raised")).toBeNull());
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("can't be told without a dev server, nor while its CSS doesn't load, which is asked again", async () => {
    const { tokenRefusal } = await import("./token-css");
    const fetch = vi
      .fn()
      .mockImplementationOnce(async () => json({ error: "Tailwind's variants didn't load" }, 500))
      .mockImplementationOnce(async () => json({ error: typo }, 400))
      .mockImplementation(async () => new Response("<!doctype html><title>App</title>", { headers: { "Content-Type": "text/html" } }));
    vi.stubGlobal("fetch", fetch);
    expect(tokenRefusal(surface, "hovr:raised")).toBeUndefined();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(tokenRefusal(surface, "hovr:raised")).toBeUndefined();
    await vi.waitFor(() => expect(tokenRefusal(surface, "hovr:raised")).toBe(typo));
    // Then no dev server answers, the settings either: nothing more is asked, and nothing is known.
    expect(tokenRefusal(surface, "lg:raised")).toBeUndefined();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(tokenRefusal(surface, "xl:raised")).toBeUndefined();
    expect(tokenRefusal(surface, "lg:raised")).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe("taking the CSS away", () => {
  it("drops each piece no element is in the scope of any more, and keeps its blocks for the next", async () => {
    const { addCss, pruneCss } = await import("./token-css");
    const one = previewed("flat md:sunken");
    const two = previewed("raised md:sunken");
    addCss(document, "one", "@layer base { @media (hover: hover) { a { --one: 1; } } }", '[data-surface="flat md:sunken"]');
    const { sheet } = document.head.lastElementChild as HTMLStyleElement;
    const layer = sheet!.cssRules[0] as CSSLayerBlockRule;
    const block = layer.cssRules[0];
    addCss(document, "two", "@layer base { a { --two: 1; } @media (hover: hover) { b { --two: 2; } } c { --two: 3; } }", '[data-surface="raised md:sunken"]');
    // In its own order, in the blocks that were there.
    expect(own()).toMatch(/--two: 1[\s\S]*--two: 2[\s\S]*--two: 3/);
    expect(sheet!.cssRules).toHaveLength(1);
    expect(layer.cssRules).toHaveLength(3);
    pruneCss(document);
    expect(own()).toContain("--one");
    one.remove();
    pruneCss(document);
    expect(own()).not.toContain("--one");
    expect(own()).toContain("--two: 2");
    two.removeAttribute("data-surface");
    pruneCss(document);
    expect(own()).toBeNull();
    expect(Array.from(layer.cssRules)).toEqual([block]);
  });

  it("stays after a stylesheet the page adds, with the pieces it had", async () => {
    const { addCss } = await import("./token-css");
    previewed("flat");
    addCss(document, "one", "a { --one: 1; }", '[data-surface="flat"]');
    addStyle("p { color: red; }");
    addCss(document, "two", "a { --two: 1; }", '[data-surface="flat"]');
    expect(document.head.lastElementChild!.hasAttribute("data-surfacent-css")).toBe(true);
    expect(own()).toContain("--one: 1");
    expect(own()).toContain("--two: 1");
  });

  it("adds nothing when the element left the scope before the answer came", async () => {
    const { ensureTokenCss } = await import("./token-css");
    addStyle(PAGE);
    let answer!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    const element = previewed("flat md:sunken lg:raised");
    ensureTokenCss(document, surface, "flat md:sunken lg:raised", SCOPE);
    element.removeAttribute("data-design-preview");
    answer(json({ css: ANSWER, problems: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(own()).toBeNull();
  });
});
