// surfacent's Vite plugin (packages/tool/vite.ts) on real projects: the lint
// in development (the terminal and Vite's overlay) and in `vite build` (it
// only warns), the same decisions `surfacent lint` makes, the project's CSS
// found the way Tailwind's Vite plugin finds it, and the dev server's
// /__surfacent/css, which the toolbar's previews read.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import tailwindcss from "@tailwindcss/vite";
import { build, createServer } from "vite";
import type { InlineConfig, Logger, Plugin, PluginOption, Rolldown, ViteDevServer } from "vite";
import { surfacent } from "../../tool/vite.ts";
import browserConfig from "./browser/vitest.config.ts";

const repo = fileURLToPath(new URL("../../..", import.meta.url));
const plugin = `@plugin "${path.join(repo, "packages/core/src/tailwind.ts")}";\n`;
const temporary: string[] = [];
const servers: ViteDevServer[] = [];

after(async () => {
  await Promise.all(servers.map((server) => server.close()));
  for (const folder of temporary) fs.rmSync(folder, { recursive: true, force: true });
});

/** A project with these files and the repo's packages installed, Vite's cache outside it. */
function project(files: Record<string, string>): { root: string; cacheDir: string } {
  const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "surfacent-vite-")));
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

/** A page that loads these stylesheets, with no script. */
const page = (...stylesheets: string[]) =>
  `<!doctype html>\n<html><head>${stylesheets.map((href) => `<link rel="stylesheet" href="${href}">`).join("")}</head><body></body></html>\n`;

/** A logger that keeps what Vite and the plugins say, without colors. */
function recorder(): { logger: Logger; lines: string[] } {
  const lines: string[] = [];
  const keep = (message: string) => void lines.push(stripVTControlCharacters(message));
  return { logger: { info() {}, warn: keep, warnOnce: keep, error: keep, clearScreen() {}, hasErrorLogged: () => false, hasWarned: false }, lines };
}

/** `file:line:column  severity  message` in what was printed, as `surfacent lint` prints each problem. */
const problems = (lines: string[]) => lines.flatMap((line) => line.match(/\S+:\d+:\d+ {2}(?:error|warning) .*/g) ?? []).sort();

/** Polls until `check` passes. */
async function until(check: () => boolean, what: string, ms = 10_000) {
  const deadline = Date.now() + ms;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** `vite build` of a project, written in memory: what it printed, and its CSS. */
async function viteBuild(root: string, cacheDir: string, config: InlineConfig = {}) {
  const { logger, lines } = recorder();
  const result = await build({
    root,
    cacheDir,
    configFile: false,
    customLogger: logger,
    logLevel: "warn",
    plugins: [tailwindcss(), surfacent({ mcpConfig: false })],
    build: { write: false, minify: false, cssMinify: false },
    ...config,
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[];
  const css = outputs
    .flatMap((output) => output.output)
    .flatMap((file) => (file.type === "asset" && file.fileName.endsWith(".css") ? [String(file.source)] : []))
    .join("\n");
  return { lines, css };
}

/** A dev server in middleware mode, with what it printed and what it sent to Vite's overlay. */
async function devServer(root: string, cacheDir: string, plugins: PluginOption[], config: InlineConfig = {}) {
  const { logger, lines } = recorder();
  const sent: { type: string; err?: Record<string, unknown> }[] = [];
  const overlay: Plugin = {
    name: "record-overlay",
    configureServer(server) {
      server.ws.send = ((payload: { type: string }) => void sent.push(payload)) as typeof server.ws.send;
    },
  };
  const server = await createServer({
    root,
    cacheDir,
    configFile: false,
    customLogger: logger,
    logLevel: "info",
    optimizeDeps: { noDiscovery: true },
    ...config,
    plugins: [overlay, ...plugins],
    server: { middlewareMode: true, ws: false, ...config.server },
  });
  servers.push(server);
  return { server, lines, sent };
}

/**
 * Waits until the server's watcher reports a file written in `folder`. While
 * it still reads the project at start, a file written there counts as one it
 * found, with no event: a new file the lint is to check must come after.
 */
async function watching(server: ViteDevServer, folder: string) {
  const probe = path.join(folder, ".watch-probe");
  let heard = false;
  const hear = (file: string) => {
    heard ||= file === probe;
  };
  server.watcher.on("add", hear).on("change", hear);
  try {
    await until(() => {
      if (!heard) fs.writeFileSync(probe, String(Date.now()));
      return heard;
    }, "the watcher");
  } finally {
    server.watcher.off("add", hear).off("change", hear);
    fs.rmSync(probe, { force: true });
  }
}

/** Runs `surfacent lint` on a project: its exit code and the problems it printed. */
function cliLint(root: string) {
  const result = spawnSync(process.execPath, [path.join(repo, "packages/mcp/src/cli.ts"), "lint", "."], { cwd: root, encoding: "utf8" });
  return { code: result.status, problems: problems(result.stdout.split("\n")) };
}

const errors = { "index.html": page("/src/index.css"), "src/index.css": `@import "tailwindcss";\n${plugin}`, "src/App.tsx": '<div data-surface="rasied" />\n<a data-surface="hovr:up" />\n' };

test("vite build only warns: it prints each problem and still builds", async () => {
  const { root, cacheDir } = project(errors);
  const { lines, css } = await viteBuild(root, cacheDir);
  assert.ok(css.includes('[data-surface~="raised"]'), "the build wrote its CSS");
  assert.deepEqual(problems(lines), [
    'src/App.tsx:1:20  error    data-surface: "rasied" isn\'t a value. Did you mean "raised"?',
    'src/App.tsx:2:18  error    data-surface: "hovr" in "hovr:up" isn\'t a Tailwind variant or one of this project\'s. Did you mean "hover"?',
  ]);
});

test("in development, each problem shows in the terminal and the errors on Vite's overlay, with file and line", async () => {
  const { root, cacheDir } = project(errors);
  const { server, lines, sent } = await devServer(root, cacheDir, [tailwindcss(), surfacent({ mcpConfig: false })]);
  await until(() => problems(lines).length === 2, "the lint at start");
  const [payload] = sent;
  assert.equal(sent.length, 1);
  assert.equal(payload.type, "error");
  assert.equal(payload.err?.plugin, "surfacent");
  assert.deepEqual(payload.err?.loc, { file: path.join(root, "src/App.tsx"), line: 1, column: 20 });
  assert.equal(payload.err?.frame, ['1 | <div data-surface="rasied" />', `  | ${" ".repeat(19)}^`, '2 | <a data-surface="hovr:up" />'].join("\n"));

  // A file written while it runs is checked too, once its watcher has read the project.
  await watching(server, path.join(root, "src"));
  fs.writeFileSync(path.join(root, "src/New.tsx"), 'export const New = () => <div data-surface="flat-2" />;\n');
  await until(() => problems(lines).some((line) => line.startsWith("src/New.tsx:1:45  error")), "the new file's problem");
  await until(() => sent.length === 2, "the new file's overlay");
});

test("with Vite's overlay off, the errors stay in the terminal", async () => {
  const { root, cacheDir } = project(errors);
  const { lines, sent } = await devServer(root, cacheDir, [tailwindcss(), surfacent({ mcpConfig: false })], { server: { hmr: { overlay: false } } });
  await until(() => problems(lines).length === 2, "the lint at start");
  assert.deepEqual(sent, []);
});

test("the browser tests' server keeps the errors off the page, though vitest turns HMR off and with it the overlay setting", async () => {
  // Its plugins, out of the arrays they come in (`tailwindcss()` gives several).
  const plugins: unknown[] = (browserConfig.plugins ?? []).flat(3);
  const fromConfig = plugins.find((entry): entry is Plugin => typeof entry === "object" && entry !== null && "name" in entry && entry.name === "surfacent:settings");
  assert.ok(fromConfig, "vitest.config.ts uses surfacent's plugin");
  const { root, cacheDir } = project(errors);
  // What vitest's own config hook sets, over the config's `server.hmr`.
  const vitest: Plugin = { name: "vitest-server-defaults", config: { order: "pre", handler: () => ({ server: { hmr: false } }) } };
  const { server, lines, sent } = await devServer(root, cacheDir, [vitest, tailwindcss(), fromConfig], { server: browserConfig.server });
  assert.equal(server.config.server.hmr, false);
  await until(() => problems(lines).length === 2, "the lint at start");
  assert.deepEqual(sent, []);
});

test("with two CSS files that load the plugin, the build, the dev server and `surfacent lint` accept a prefix either one defines", async () => {
  const { root, cacheDir } = project({
    "index.html": page("/src/index.css", "/src/admin.css"),
    "src/index.css": `@import "tailwindcss";\n@custom-variant selected (&[aria-selected="true"]);\n${plugin}`,
    "src/admin.css": `@import "tailwindcss";\n@custom-variant pinned (&[data-pinned="true"]);\n${plugin}`,
    "src/App.tsx": '<a data-surface="selected:raised" />\n',
    "src/Admin.tsx": '<a data-surface="pinned:raised" />\n<a data-surface="pined:raised" />\n',
  });
  const expected = [`src/Admin.tsx:2:18  error    data-surface: "pined" in "pined:raised" isn't a Tailwind variant or one of this project's. Did you mean "pinned"?`];
  const built = await viteBuild(root, cacheDir);
  assert.deepEqual(problems(built.lines), expected);
  // Each token gets its CSS from the stylesheet that defines its prefix.
  assert.ok(built.css.includes('[data-surface~="selected:raised"]') && built.css.includes('[data-surface~="pinned:raised"]'), "both tokens have CSS");
  const dev = await devServer(root, cacheDir, [tailwindcss(), surfacent({ mcpConfig: false })]);
  await until(() => problems(dev.lines).length > 0, "the lint at start");
  assert.deepEqual(problems(dev.lines), expected);
  assert.deepEqual(cliLint(root), { code: 1, problems: expected });
});

test("a value one CSS file names is that file's: its tokens with a prefix get CSS there, and the lint takes it", async () => {
  const { root, cacheDir } = project({
    "index.html": page("/src/index.css", "/src/admin.css"),
    "src/index.css": `@import "tailwindcss";\n${plugin.trimEnd().slice(0, -1)} { material-ice-blur: 2; }\n`,
    "src/admin.css": `@import "tailwindcss";\n${plugin}`,
    "src/App.tsx": '<a data-surface="raised" data-material="md:ice" />\n',
  });
  const { lines, css } = await viteBuild(root, cacheDir);
  assert.deepEqual(problems(lines), []);
  assert.equal(css.split('[data-material~="md:ice"]').length - 1, 1);
  assert.deepEqual(cliLint(root), { code: 0, problems: [] });
});

test("the CSS is read the way Tailwind's Vite plugin reads it: through Vite's aliases", async () => {
  const { root, cacheDir } = project({
    "index.html": page("/src/index.css"),
    "src/index.css": `@import "tailwindcss";\n@import "@/styles/variants.css";\n${plugin}`,
    "src/styles/variants.css": '@custom-variant pinned (&[data-pinned="true"]);\n',
    "src/App.tsx": '<div className="pinned:underline" data-surface="flat pinned:raised" />\n',
  });
  const { lines, css } = await viteBuild(root, cacheDir, { resolve: { alias: { "@": path.join(root, "src") } } });
  assert.deepEqual(
    lines.filter((line) => /\[surfacent\]|surfacent:settings/.test(line)),
    [],
  );
  assert.ok(css.includes('[data-surface~="pinned:raised"]'), "the alias's variant gives the token its CSS");
});

/** The address a dev server answers at while the test runs. */
async function listen(t: TestContext, server: ViteDevServer): Promise<string> {
  const listening = http.createServer(server.middlewares);
  await new Promise<void>((resolve) => listening.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => listening.close(() => resolve())));
  return `http://127.0.0.1:${(listening.address() as AddressInfo).port}`;
}

test("/__surfacent/settings writes each setting where the block has it, the new ones at its end, and keeps the rest", async (t) => {
  const start = '@import "tailwindcss";\n/* the look */\n@plugin "surfacent/tailwind"';
  const { root, cacheDir } = project({ "index.html": page("/src/index.css"), "src/index.css": `${start};\n` });
  const file = path.join(root, "src/index.css");
  const { server } = await devServer(root, cacheDir, [surfacent({ mcpConfig: false })]);
  const address = `${await listen(t, server)}/__surfacent/settings`;
  const save = async (block: string, options: Record<string, unknown>) => {
    fs.writeFileSync(file, `${start}${block}\nbody {}\n`);
    const response = await fetch(address, { method: "POST", body: JSON.stringify({ options }) });
    const body = (await response.json()) as { options?: Record<string, string>; error?: string };
    const css = fs.readFileSync(file, "utf8");
    assert.ok(css.startsWith(start) && css.endsWith("\nbody {}\n"), css);
    return { status: response.status, block: css.slice(start.length, -"\nbody {}\n".length), ...body };
  };
  assert.deepEqual(await save(" {\n  /* clear, surface-step: 1; */\n  material-ice-clarity: 1;\n  strict:1;\n  surface-step: 0.03; /* a level */\n}", { "surface-step": "0.05", "material-ice-clarity": 0.8, "surface-hue": 200 }), {
    status: 200,
    file: "src/index.css",
    options: { "material-ice-clarity": "0.8", strict: "1", "surface-step": "0.05", "surface-hue": "200" },
    block: " {\n  /* clear, surface-step: 1; */\n  material-ice-clarity: 0.8;\n  strict:1;\n  surface-step: 0.05; /* a level */\n  surface-hue: 200;\n}",
  });
  // A block that doesn't end its last option, one with none, and one that isn't there.
  assert.equal((await save(" { surface-step: 0.03 /* a level */ }", { "surface-hue": 200 })).block, " { surface-step: 0.03 /* a level */;\n  surface-hue: 200;\n}");
  assert.equal((await save(" {}", { "surface-hue": 200 })).block, " {\n  surface-hue: 200;\n}");
  assert.equal((await save(";", { "surface-hue": 200 })).block, " {\n  surface-hue: 200;\n}");
  // Only settings are written, or nothing.
  const refused = await save(" { surface-step: 0.03; }", { "surface-step": "0.05; } body { color: red" });
  assert.deepEqual([refused.status, refused.block], [500, " { surface-step: 0.03; }"]);
});

test("/__surfacent/css serves the CSS of several tokens of one aspect, in Tailwind's order, as the build writes them, and the lint's warning on each", async (t) => {
  const { root, cacheDir } = project({ "index.html": page("/src/index.css"), "src/index.css": `@import "tailwindcss";\n${plugin}` });
  const { server } = await devServer(root, cacheDir, [tailwindcss(), surfacent({ mcpConfig: false })]);
  const address = await listen(t, server);
  const ask = async (query: string) => {
    const response = await fetch(`${address}/__surfacent/css?${query}`);
    return {
      status: response.status,
      body: (await response.json()) as { css?: string; problems?: { token: string; message: string }[]; warnings?: { token: string; message: string }[]; error?: string },
    };
  };
  const tokens = ["md:sunken", "aria-selected:raised", "hover:up", "aria-selected:raised", " active:down "];
  const several = await ask(`aspect=surface&${tokens.map((token) => `token=${encodeURIComponent(token)}`).join("&")}`);
  assert.equal(several.status, 200);
  assert.deepEqual(several.body.problems, []);
  assert.deepEqual(several.body.warnings, []);
  const css = several.body.css ?? "";
  assert.ok(css.startsWith("@layer base {\n") && css.endsWith("\n}\n"), "one block");
  const at = (token: string) => css.indexOf(`[data-surface~="${token}"]`);
  assert.ok(at("hover:up") >= 0 && at("hover:up") < at("active:down") && at("active:down") < at("aria-selected:raised") && at("aria-selected:raised") < at("md:sunken"), css);
  assert.equal(css.split('[data-surface~="aria-selected:raised"]').length - 1, 1, "a token asked twice comes once");

  // One token, as before.
  const one = await ask("aspect=surface&token=md%3Asunken");
  assert.equal(one.status, 200);
  assert.ok(one.body.css?.includes('[data-surface~="md:sunken"]'));
  // A token that doesn't compile is left out and named; with none that does, it's a 400.
  const mixed = await ask("aspect=surface&token=hovr%3Araised&token=md%3Asunken");
  assert.equal(mixed.status, 200);
  assert.ok(mixed.body.css?.includes('[data-surface~="md:sunken"]') && !mixed.body.css.includes("hovr"));
  assert.deepEqual(mixed.body.problems, [
    { token: "hovr:raised", message: `data-surface: "hovr" in "hovr:raised" isn't a Tailwind variant or one of this project's. Did you mean "hover"?` },
  ]);
  // A token that compiles with a warning (a negated :visited) comes with the lint's message, for the toolbar's marks.
  const warned = await ask("aspect=surface&token=not-visited%3Araised&token=md%3Asunken");
  assert.equal(warned.status, 200);
  assert.ok(warned.body.css?.includes('[data-surface~="not-visited:raised"]') && warned.body.css.includes('[data-surface~="md:sunken"]'), warned.body.css);
  assert.deepEqual(warned.body.problems, []);
  assert.deepEqual(warned.body.warnings, [
    {
      token: "not-visited:raised",
      message: `data-surface: "not-visited:raised" is the same as "raised", with no prefix: browsers take only a link's colors from :visited, and attributes work through variables, so to them no link is visited.`,
    },
  ]);
  const none = await ask("aspect=surface&token=hovr%3Araised");
  assert.deepEqual(none, { status: 400, body: { error: `data-surface: "hovr" in "hovr:raised" isn't a Tailwind variant or one of this project's. Did you mean "hover"?` } });
  assert.equal((await ask("aspect=surface")).status, 400);
  assert.equal((await ask("aspect=shiny&token=md%3Asunken")).status, 400);
});
