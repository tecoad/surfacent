// API-DRAFT.md, "Casos que precisam funcionar" › "Ferramentas e ambiente", the
// rows the browser suite can't judge from inside Vite's page: a built page
// opened without JavaScript (light and dark), a token written while the dev
// server runs, and a build with the plugin turned off. Each one builds or
// serves a real project with Vite, and Chrome (the one installed, as the
// browser suite uses) measures the computed style.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import tailwindcss from "@tailwindcss/vite";
import { chromium } from "playwright";
import type { Browser, BrowserContextOptions, Page } from "playwright";
import { build, createServer, preview } from "vite";
import type { InlineConfig, Logger } from "vite";
import { surfacent } from "../../tool/vite.ts";

const repo = fileURLToPath(new URL("../../..", import.meta.url));
const plugin = `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}";\n`;
const temporary: string[] = [];
let browser: Browser;

before(async () => {
  browser = await chromium.launch({ channel: "chrome", headless: true });
});

after(async () => {
  await browser?.close();
  for (const folder of temporary) fs.rmSync(folder, { recursive: true, force: true });
});

/** A project with these files and the repo's packages installed, Vite's cache outside it. */
function project(files: Record<string, string>): { root: string; cacheDir: string } {
  const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "surfacent-environment-")));
  temporary.push(work);
  const root = path.join(work, "app");
  fs.mkdirSync(root);
  fs.symlinkSync(path.join(repo, "node_modules"), path.join(root, "node_modules"));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
  return { root, cacheDir: path.join(work, "cache") };
}

/** A logger that keeps what Vite and the plugins warn about, without colors. */
function recorder(): { logger: Logger; warnings: string[] } {
  const warnings: string[] = [];
  const keep = (message: string) => void warnings.push(stripVTControlCharacters(message));
  return { logger: { info() {}, warn: keep, warnOnce: keep, error: keep, clearScreen() {}, hasErrorLogged: () => false, hasWarned: false }, warnings };
}

/** The draft's page, rendered on the server: markup, a stylesheet, and a script that marks the page if it runs. */
const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <link rel="stylesheet" href="/src/main.css">
  </head>
  <body>
    <article id="card" data-surface="raised" data-corner="1" class="p-6">
      <h2 data-text="heading">Projetos</h2>
      <div id="inner" data-surface="flat md:sunken" class="p-4">Inside</div>
    </article>
    <button id="publish" data-surface="raised hover:up active:down" data-color="accent" data-corner="concentric" class="h-(--density-control) px-(--density-inset)">Publicar</button>
    <div id="selected" aria-selected="true" data-surface="flat aria-selected:raised" class="p-4">Selected</div>
    <div id="migrating" data-surface="raised" data-corner="1" data-text="caption" class="bg-white border border-gray-200 rounded-lg text-lg shadow-lg p-4">Half migrated</div>
    <div id="legacy" class="bg-red-500 text-blue-500 rounded-lg p-4">Classes only</div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`;

const SITE = { "index.html": PAGE, "src/main.css": `@import "tailwindcss";\n${plugin}`, "src/main.ts": 'document.documentElement.dataset.js = "ran";\n' };

/** `vite build` of a project to its dist folder: what it warned about. */
async function viteBuild(root: string, cacheDir: string, config: InlineConfig = {}): Promise<string[]> {
  const { logger, warnings } = recorder();
  await build({ root, cacheDir, configFile: false, customLogger: logger, logLevel: "warn", plugins: [tailwindcss(), surfacent({ mcpConfig: false })], ...config });
  return warnings;
}

/** Serves a built project's dist folder, as any static server would, until the test ends: its URL. */
async function serve(t: TestContext, root: string, cacheDir: string): Promise<string> {
  const server = await preview({ root, cacheDir, configFile: false, logLevel: "silent", preview: { port: 0, host: "127.0.0.1" } });
  t.after(() => server.close());
  const url = server.resolvedUrls?.local[0];
  assert.ok(url, "the static server's URL");
  return url;
}

/** A page in a new browser context at the browser suite's size, closed after the test. */
async function open(t: TestContext, url: string, options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

interface Paint {
  /** OKLab's lightness and chroma of the fill, as the screen gets it (through a canvas, whatever the color space). */
  lightness: number;
  chroma: number;
  radius: string;
  shadow: string;
  fontSize: string;
  /** OKLab's chroma of the text. */
  inkChroma: number;
}

/** What an element shows: its fill, corners, shadow and text. */
function paint(page: Page, selector: string): Promise<Paint> {
  return page.$eval(selector, (element) => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("no canvas");
    /** A CSS color as OKLab, from the sRGB pixel it paints. */
    const oklab = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
      const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
      return { lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, chroma: Math.hypot(a, bb) };
    };
    const style = getComputedStyle(element);
    const fill = oklab(style.backgroundColor);
    return { ...fill, radius: style.borderTopLeftRadius, shadow: style.boxShadow, fontSize: style.fontSize, inkChroma: oklab(style.color).chroma };
  });
}

/** Less than a level apart (0.03 of lightness by default) and more than rounding: two tones that differ by a level. */
const STEP = 0.01;

test("a page rendered on the server, without JS: already painted, at rest and with its prefixed values", async (t) => {
  const { root, cacheDir } = project(SITE);
  assert.deepEqual(await viteBuild(root, cacheDir), []);
  const page = await open(t, await serve(t, root, cacheDir), { javaScriptEnabled: false, colorScheme: "light" });
  assert.equal(await page.$eval("html", (html) => html.dataset.js ?? null), null, "no script ran");
  const [body, card, inner, selected, publish, migrating] = await Promise.all(["body", "#card", "#inner", "#selected", "#publish", "#migrating"].map((selector) => paint(page, selector)));
  // At rest: the card stands above the ground, with the corner's radius and a shadow.
  assert.ok(card.lightness > body.lightness + STEP, `card ${card.lightness} on ground ${body.lightness}`);
  assert.equal(card.radius, "12px");
  assert.notEqual(card.shadow, "none");
  assert.ok(publish.chroma > 0.08, `the accent button is filled: chroma ${publish.chroma}`);
  // Prefixed: md:sunken from 768px (the page is 1024 wide), aria-selected:raised where it's selected.
  assert.ok(inner.lightness < card.lightness - STEP, `md:sunken ${inner.lightness} in the card ${card.lightness}`);
  assert.ok(selected.lightness > body.lightness + STEP, `aria-selected:raised ${selected.lightness} on ground ${body.lightness}`);
  // The attributes win over the classes they own.
  assert.equal(migrating.radius, "12px");
  assert.notEqual(migrating.fontSize, "18px");
});

test("a dark system without JS: the page opens dark", async (t) => {
  const { root, cacheDir } = project(SITE);
  assert.deepEqual(await viteBuild(root, cacheDir), []);
  const page = await open(t, await serve(t, root, cacheDir), { javaScriptEnabled: false, colorScheme: "dark" });
  assert.equal(await page.$eval("html", (html) => html.dataset.js ?? null), null, "no script ran");
  assert.equal(await page.$eval("html", (html) => getComputedStyle(html).colorScheme), "dark");
  const [body, card] = await Promise.all([paint(page, "body"), paint(page, "#card")]);
  assert.ok(body.lightness < 0.3, `the ground is dark: ${body.lightness}`);
  assert.ok(card.lightness > body.lightness + STEP, `card ${card.lightness} on ground ${body.lightness}`);
});

test("writing md:raised while the dev server runs: it applies without a restart", async (t) => {
  const { root, cacheDir } = project({
    "index.html": '<!doctype html>\n<html><head><script type="module" src="/src/main.ts"></script></head><body><div id="panel" data-surface="flat" class="p-4">Panel</div></body></html>\n',
    "src/main.css": `@import "tailwindcss";\n${plugin}`,
    "src/main.ts": 'import "./main.css";\n',
  });
  const server = await createServer({
    root,
    cacheDir,
    configFile: false,
    logLevel: "silent",
    optimizeDeps: { noDiscovery: true },
    plugins: [tailwindcss(), surfacent({ mcpConfig: false })],
    server: { port: 0, host: "127.0.0.1" },
  });
  t.after(() => server.close());
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  assert.ok(url);
  const page = await open(t, url, { colorScheme: "light" });
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor !== "rgba(0, 0, 0, 0)", undefined, { timeout: 10_000 });
  /** Waits until the panel's fill is where `check` wants it, against the ground. */
  const settles = async (check: (panel: number, ground: number) => boolean, what: string) => {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const [panel, ground] = await Promise.all([paint(page, "#panel"), paint(page, "body")]);
      if (check(panel.lightness, ground.lightness)) return;
      if (Date.now() > deadline) throw new Error(`${what}: the panel's ${panel.lightness} on the ground's ${ground.lightness}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  // The code doesn't have the token yet: nothing for it.
  await page.$eval("#panel", (panel) => panel.setAttribute("data-surface", "flat md:raised"));
  await settles((panel, ground) => Math.abs(panel - ground) < STEP, "flat before the token is written");
  fs.writeFileSync(path.join(root, "src/Panel.tsx"), 'export const Panel = () => <div data-surface="flat md:raised" />;\n');
  await settles((panel, ground) => panel > ground + STEP, "raised once it's written");
  // Edited, it moves on.
  await page.$eval("#panel", (panel) => panel.setAttribute("data-surface", "flat md:sunken"));
  fs.writeFileSync(path.join(root, "src/Panel.tsx"), 'export const Panel = () => <div data-surface="flat md:sunken" />;\n');
  await settles((panel, ground) => panel < ground - STEP, "sunken once it's edited");
});

test("turning the plugin off mid-migration: the classes still there apply again, without errors", async (t) => {
  const off = { ...SITE, "src/main.css": '@import "tailwindcss";\n' };
  // The @plugin line gone, with surfacent's Vite plugin still in the config, and without it.
  for (const plugins of [[tailwindcss(), surfacent({ mcpConfig: false })], [tailwindcss()]]) {
    const { root, cacheDir } = project(off);
    assert.deepEqual(await viteBuild(root, cacheDir, { plugins }), []);
    const page = await open(t, await serve(t, root, cacheDir), { javaScriptEnabled: false });
    const [migrating, legacy] = await Promise.all([paint(page, "#migrating"), paint(page, "#legacy")]);
    // bg-white, rounded-lg, text-lg and shadow-lg on the half-migrated element; the legacy one keeps its red and blue.
    assert.ok(migrating.lightness > 0.999 && migrating.chroma < 0.001, `bg-white: ${migrating.lightness}`);
    assert.equal(migrating.radius, "8px");
    assert.equal(migrating.fontSize, "18px");
    assert.notEqual(migrating.shadow, "none");
    assert.ok(legacy.chroma > 0.15 && legacy.inkChroma > 0.15, `bg-red-500 ${legacy.chroma}, text-blue-500 ${legacy.inkChroma}`);
  }
});
