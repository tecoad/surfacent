// surfacent's Vite plugin:
//
// - Adds the CSS of every token with a prefix written in the code (`md:raised`,
//   `hover:up`) to the CSS that loads surfacent's Tailwind plugin, which only
//   writes the words at rest. The code is where that CSS tells Tailwind to
//   look (`@source`, `source()`), the Vite root by default. The CSS is read
//   the way Tailwind's Vite plugin reads it, through Vite's aliases. In
//   development it follows the code and the CSS: a new token, or a
//   `@custom-variant` in a stylesheet it imports or a plugin it loads, applies
//   without a restart.
// - Checks every data-* attribute (the lint), as `surfacent lint` does: a
//   prefix any CSS file that loads the plugin knows is the project's. In
//   development in the terminal, errors also on Vite's overlay unless it's
//   off; in the build as warnings. It never fails a build: `surfacent lint`
//   does, in CI.
// - Serves /__surfacent/settings so the toolbar can read and write the
//   settings in the `@plugin "surfacent/tailwind"` block of your CSS (Save),
//   and /__surfacent/css, the CSS of tokens of one aspect, for the toolbar's
//   preview of a token the code doesn't have yet.
// - Serves /__surfacent/mcp for the toolbar's MCP page: whether surfacent's
//   MCP server is running, and the commands that start it.
// - Adds surfacent's MCP server to the project's .mcp.json, which Claude Code
//   reads (it asks once before starting a project's server).
//
// The toolbar itself comes compiled; this repo's demo compiles it from source
// with `surfacentSource()` from ./dev.ts.

import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { aspects, parseAttribute, STRICT } from "surfacent-core";
import {
  defaultEngine,
  extractTokens,
  findPluginCss,
  formatDiagnostic,
  generate,
  lintProject,
  lintSource,
  listFiles,
  loadEngine,
  PLUGIN_BLOCK,
  pluginOptions,
  sourceFilter,
  sourceFolders,
} from "surfacent-core/engine";
import type { Aspect } from "surfacent-core";
import type { Diagnostic, Engine, FoundToken, Resolvers } from "surfacent-core/engine";
import type { HmrOptions, Logger, Plugin, ResolvedConfig, ViteDevServer } from "vite";

type PluginBlockOptions = Record<string, string>;

// The server only writes what the toolbar sends: the toolbar always has the
// current aspect registry (it hot-reloads), the dev server process doesn't.
const OPTION_KEY = /^[a-z][a-z0-9-]*$/;
const OPTION_VALUE = /^-?(?:\d+\.?\d*|\.\d+)$/;
/** An option in the block, its key, its colon and its value, or a comment, which holds none. */
const OPTION = /\/\*[\s\S]*?\*\/|([\w-]+)(\s*:\s*)[^;/]*[^;/\s]/g;

/** Problems the terminal shows at once; `surfacent lint` lists them all. */
const SHOWN = 30;

export interface SurfacentOptions {
  /** CSS file with the `@plugin` block, relative to the Vite root. */
  css?: string;
  /** Port of surfacent's MCP server (its `--port`). Defaults to SURFACENT_PORT, like the server, then 4848. */
  mcpPort?: number;
  /** Add surfacent's MCP server to the project's .mcp.json. Defaults to true. */
  mcpConfig?: boolean;
  /**
   * Show the lint's errors on Vite's error overlay in development, besides
   * the terminal. Defaults to Vite's own setting, `server.hmr.overlay`.
   */
  overlay?: boolean;
}

/** The files one CSS reads tokens from: where its sources say, and a check for a file that appears. */
interface Scope {
  /** Its sources and the words its attributes take, as JSON: a new engine with the same ones keeps the scope. */
  key: string;
  /** The aspects as this CSS has them, with the values it names. */
  aspects: readonly Aspect[];
  /** The tokens with a prefix in each of its files. */
  files: Map<string, FoundToken[]>;
  accepts: (file: string) => boolean;
}

export function surfacent({ css = "src/index.css", mcpPort = Number(process.env.SURFACENT_PORT) || 4848, mcpConfig = true, overlay }: SurfacentOptions = {}): Plugin {
  let root = process.cwd();
  let cssFile = "";
  let building = false;
  let logger: Logger | undefined;
  let server: ViteDevServer | undefined;
  // Vite's resolvers, for the files the CSS names (its aliases).
  let resolvers: Resolvers | undefined;
  // Whether the lint's errors go to Vite's overlay as well.
  let overlaid = false;
  // The CSS modules that load surfacent's plugin (they declare its strict
  // variable), by id, with their file: the build adds its CSS to these.
  const tracked = new Map<string, string>();
  // The CSS files under the root that load the plugin, as `surfacent lint`
  // finds them: found again when one appears, goes, or adds or drops it.
  let rootCss: string[] | undefined;
  // The files each of those CSS files reads tokens from, by file.
  const scopes = new Map<string, Scope>();
  // The diagnostics last shown for each file, so a save without changes shows nothing again.
  const shown = new Map<string, string>();
  // The engine each CSS file last had: a new one (a new @custom-variant) checks the code again.
  const engines = new Map<string, Engine>();
  // The files the lint checks: where the sources of its engines say.
  let checked: { engines: Engine[]; accepts: (file: string) => boolean } | undefined;
  const warned = new Set<string>();
  let linted = false;
  let reloading: ReturnType<typeof setTimeout> | undefined;
  const pending = new Set<string>();

  const warn = (message: string) => {
    if (warned.has(message)) return;
    warned.add(message);
    logger?.warn(`[surfacent] ${message}`, { timestamp: true });
  };

  /** Reads a file's tokens again for a CSS that takes them from it (none with null). Whether they changed. */
  const index = ({ aspects: own, files }: Scope, file: string, content: string | null): boolean => {
    const found = content === null ? [] : extractTokens(content, own);
    const before = files.get(file) ?? [];
    files.set(file, found);
    return tokenKeys(before) !== tokenKeys(found);
  };

  /** The files a CSS reads tokens from, read the first time, and watched where Vite doesn't watch already. */
  const scopeOf = (file: string, engine: Engine): Scope => {
    const key = JSON.stringify([engine.sources, engine.aspects.map((aspect) => aspect.values.map(({ value }) => value))]);
    const current = scopes.get(file);
    if (current?.key === key) return current;
    const scope: Scope = { key, aspects: engine.aspects, files: new Map(), accepts: sourceFilter(root, engine.sources) };
    const files = listFiles(root, engine.sources);
    for (const source of files) index(scope, source, read(source));
    scopes.set(file, scope);
    // Vite watches its root: sources outside it are watched here, so their
    // tokens apply without a restart too. A folder above the root would be
    // too much to watch, so only the files found there are.
    const outside = [
      ...sourceFolders(root, engine.sources).filter((folder) => !within(root, folder) && !within(folder, root)),
      ...files.filter((source) => !within(root, source)),
    ];
    if (server && outside.length) server.watcher.add(outside);
    return scope;
  };

  const engineFor = async (file: string): Promise<Engine | null> => {
    try {
      const engine = await loadEngine(file, resolvers);
      if (engine.error) {
        warn(
          `${path.relative(root, file)} didn't load whole (${engine.error}), so Tailwind's own variants stand in for its own and its plugins': tokens behind those get no CSS, and the lint only warns about them.`,
        );
      }
      for (const warning of engine.warnings) warn(`${path.relative(root, file)}: ${warning}`);
      return engine;
    } catch (error) {
      warn(`couldn't load Tailwind's variants from ${path.relative(root, file)} (${message(error)}): tokens with a prefix get no CSS.`);
      return null;
    }
  };

  /** The CSS files that load surfacent's plugin: those Vite loaded, the configured one, and those under the root. Sorted, as `surfacent lint` reads them. */
  const pluginCssFiles = (): string[] => {
    rootCss ??= findPluginCss(root);
    return [...new Set([...tracked.values(), ...(carriesPlugin(cssFile) ? [cssFile] : []), ...rootCss])].sort();
  };

  /** The engines of those files, or Tailwind's own variants when none loads the plugin: a prefix any of them knows is the project's. */
  const currentEngines = async (): Promise<Engine[]> => {
    const files = pluginCssFiles();
    if (!files.length) return defaultEngine(root).then((engine) => [engine], () => []);
    return (await Promise.all(files.map(engineFor))).filter((engine) => engine !== null);
  };

  /** Shows diagnostics in the terminal, and their errors on the overlay. */
  const show = (diagnostics: Diagnostic[]) => {
    if (!diagnostics.length) return;
    const lines = diagnostics.slice(0, SHOWN).map((diagnostic) => `[surfacent] ${formatDiagnostic(diagnostic, root)}`);
    if (diagnostics.length > SHOWN) lines.push(`[surfacent] …and ${diagnostics.length - SHOWN} more: \`npx surfacent lint\` lists them all.`);
    logger?.warn(lines.join("\n"), { timestamp: true });
    const errors = diagnostics.filter((diagnostic) => diagnostic.severity === "error");
    if (!errors.length || !server || !overlaid) return;
    const [first] = errors;
    server.ws.send({
      type: "error",
      err: {
        message: errors.map((diagnostic) => formatDiagnostic(diagnostic, root)).join("\n"),
        stack: "",
        plugin: "surfacent",
        id: first.file,
        loc: { file: first.file, line: first.line, column: first.column },
        frame: frame(first),
      },
    });
  };

  const remember = (file: string, diagnostics: Diagnostic[]): boolean => {
    const text = diagnostics.map((diagnostic) => formatDiagnostic(diagnostic, root)).join("\n");
    if ((shown.get(file) ?? "") === text) return false;
    if (text) shown.set(file, text);
    else shown.delete(file);
    return true;
  };

  /** Checks every file, and returns the diagnostics of those that changed since they were last shown: all of them the first time. */
  const lintAll = async () => {
    const byFile = new Map<string, Diagnostic[]>();
    for (const diagnostic of lintProject({ root, engines: await currentEngines() })) {
      byFile.set(diagnostic.file, [...(byFile.get(diagnostic.file) ?? []), diagnostic]);
    }
    for (const file of shown.keys()) if (!byFile.has(file)) byFile.set(file, []);
    return [...byFile].flatMap(([file, diagnostics]) => (remember(file, diagnostics) ? diagnostics : []));
  };

  /** Checks a file again, when it's one of the lint's: `content` reads it. */
  const lintChanged = async (file: string, content: () => string | null) => {
    const current = await currentEngines();
    if (!checked || checked.engines.length !== current.length || checked.engines.some((engine, index) => engine !== current[index])) {
      const filters = current.length ? current.map((engine) => sourceFilter(root, engine.sources)) : [sourceFilter(root)];
      checked = { engines: current, accepts: (candidate) => filters.some((accepts) => accepts(candidate)) };
    }
    if (!checked.accepts(file)) return;
    const text = content();
    const diagnostics = text === null ? [] : lintSource(current, file, text);
    if (remember(file, diagnostics)) show(diagnostics);
  };

  /** Has Vite update a CSS that loads the plugin, so a token just written gets its CSS. */
  const reload = (file: string) => {
    pending.add(file);
    clearTimeout(reloading);
    reloading = setTimeout(() => {
      for (const [id, css] of tracked) {
        if (!pending.has(css)) continue;
        for (const environment of Object.values(server?.environments ?? {})) {
          const module = environment.moduleGraph.getModuleById(id);
          if (module) environment.reloadModule(module).catch(() => {});
        }
      }
      pending.clear();
    }, 30);
  };

  return {
    // Named for its first job: the package's check looks it up by this name.
    name: "surfacent:settings",
    configResolved(config) {
      root = config.root;
      cssFile = path.resolve(root, css);
      building = config.command === "build";
      logger = config.logger;
      resolvers = viteResolvers(config);
    },
    async buildStart() {
      if (!building || linted) return;
      linted = true;
      // A build only warns: `surfacent lint` is the check that fails.
      const diagnostics = await lintAll();
      for (const diagnostic of diagnostics.slice(0, SHOWN)) this.warn(formatDiagnostic(diagnostic, root));
      if (diagnostics.length > SHOWN) this.warn(`…and ${diagnostics.length - SHOWN} more: \`npx surfacent lint\` lists them all.`);
    },
    // After @tailwindcss/vite (enforce: "pre") wrote the CSS, before Vite bundles it.
    transform: {
      filter: { id: /\.css(?:$|\?)/ },
      async handler(code, id) {
        const file = id.split("?")[0];
        if (id.startsWith("\0") || id.includes("/.vite/") || /[?&](?:raw|url)\b/.test(id) || !file.endsWith(".css") || !code.includes(STRICT.variable)) return;
        tracked.set(id, file);
        const engine = await engineFor(file);
        if (!engine) return;
        const previous = engines.get(file);
        engines.set(file, engine);
        if (server && previous && previous !== engine) {
          lintAll()
            .then(show)
            .catch((error) => warn(`couldn't check the code's attributes: ${message(error)}`));
        }
        // A stylesheet it imports or a plugin it loads changes its variants:
        // an edit there updates this CSS, and loadEngine loads it again.
        for (const dependency of engine.dependencies) if (fs.existsSync(dependency)) this.addWatchFile(dependency);
        const { files } = scopeOf(file, engine);
        const extra = generate(engine, [...files.values()].flat());
        return extra ? { code: `${code}\n${extra}`, map: null } : undefined;
      },
    },
    configureServer(devServer) {
      server = devServer;
      overlaid = overlay ?? viteOverlay(devServer.config.server.hmr);
      if (mcpConfig) addMcpConfig(devServer.config.root, mcpPort, (message) => devServer.config.logger.info(message));
      devServer.middlewares.use("/__surfacent/settings", async (req, res) => {
        try {
          if (req.method === "GET") {
            return send(res, 200, { file: path.relative(devServer.config.root, cssFile), options: readOptions(cssFile) });
          }
          if (req.method === "POST") {
            const body = JSON.parse(await readBody(req)) as { options?: Record<string, unknown> };
            const options = writeOptions(cssFile, body.options ?? {});
            return send(res, 200, { file: path.relative(devServer.config.root, cssFile), options });
          }
          send(res, 405, { error: "Method not allowed" });
        } catch (error) {
          send(res, 500, { error: message(error) });
        }
      });
      // GET ?aspect=surface&token=md:sunken&token=aria-selected:raised → { css, problems, warnings }: what
      // the build adds for those tokens, in one block in Tailwind's order. A token that doesn't compile is
      // left out and named in `problems`; with none that does, a 400 with `error`. One that compiles with
      // the lint's warning on its prefix (a negated :visited) is named in `warnings`, for the toolbar's marks.
      devServer.middlewares.use("/__surfacent/css", async (req, res) => {
        try {
          const query = new URL(req.url ?? "/", "http://localhost").searchParams;
          const aspect = aspects.find((entry) => entry.key === query.get("aspect"));
          const tokens = [...new Set(query.getAll("token").map((token) => token.trim()))].filter(Boolean);
          if (!aspect || !tokens.length) {
            return send(res, 400, { error: `Pass ?aspect=<${aspects.map((entry) => entry.key).join("|")}> and token=<one token>, once for each token.` });
          }
          // The CSS that knows every prefix and every word, or the first one.
          const current = await currentEngines();
          const ownAspect = (entry: Engine) => entry.aspects.find(({ key }) => key === aspect.key)!;
          const engine = current.find((entry) => tokens.every((token) => "css" in entry.compile(ownAspect(entry), token))) ?? current[0];
          if (!engine) return send(res, 500, { error: "Tailwind's variants didn't load: the dev server's terminal says why." });
          const own = ownAspect(engine);
          const problems = tokens.flatMap((token) => {
            const result = engine.compile(own, token);
            return "problem" in result ? [{ token, message: result.problem.message }] : [];
          });
          if (problems.length === tokens.length) return send(res, 400, { error: problems.map((problem) => problem.message).join("\n") });
          const warnings = tokens.flatMap((token) => {
            const [parsed] = problems.some((problem) => problem.token === token) ? [] : parseAttribute(own, token).tokens;
            const warning = parsed && engine.checkPrefix(own, parsed);
            return warning ? [{ token, message: warning.message }] : [];
          });
          send(res, 200, { css: generate(engine, tokens.map((token) => ({ aspect: own, token }))), problems, warnings });
        } catch (error) {
          send(res, 500, { error: message(error) });
        }
      });
      devServer.middlewares.use("/__surfacent/mcp", async (_req, res) => {
        send(res, 200, await mcpSetup(devServer.config.root, mcpPort));
      });

      // New tokens get their CSS as they're written, in each CSS that reads
      // the file, and each saved file is checked again.
      const changed = (file: string) => {
        if (file.endsWith(".css") && rootCss && carriesPlugin(file) !== rootCss.includes(file)) rootCss = undefined;
        let content: string | null | undefined;
        const text = () => (content === undefined ? (content = read(file)) : content);
        for (const [css, scope] of scopes) {
          if ((scope.files.has(file) || scope.accepts(file)) && index(scope, file, text())) reload(css);
        }
        lintChanged(file, text).catch((error) => warn(`couldn't check ${path.relative(root, file)}: ${message(error)}`));
      };
      devServer.watcher.on("add", changed);
      devServer.watcher.on("change", changed);
      devServer.watcher.on("unlink", (file) => {
        if (rootCss?.includes(file)) rootCss = undefined;
        for (const [id, loaded] of tracked) if (loaded === file) tracked.delete(id);
        for (const [css, scope] of scopes) {
          const had = Boolean(scope.files.get(file)?.length);
          scope.files.delete(file);
          if (had) reload(css);
        }
        shown.delete(file);
      });
      lintAll()
        .then(show)
        .catch((error) => warn(`couldn't check the code's attributes: ${message(error)}`));
    },
  };
}

/** surfacent's MCP server, for the toolbar: whether it runs, and the commands that start it here. */
async function mcpSetup(root: string, port: number) {
  const url = `http://127.0.0.1:${port}`;
  const health = await fetch(`${url}/health`, { signal: AbortSignal.timeout(500) })
    .then((response) => (response.ok ? (response.json() as Promise<{ name?: string }>) : undefined))
    .catch(() => undefined);
  const source = mcpSource(root);
  const server = `${source ? `node ${shellPath(source)}` : "npx -y surfacent"} mcp${port === 4848 ? "" : ` --port ${port}`}`;
  return {
    url,
    running: health?.name === "surfacent",
    commands: { agent: `claude mcp add surfacent -s user -- ${server}`, server: `${server} --http-only` },
  };
}

/** The MCP server's source entry, in surfacent's own repo; apps run the published package. */
function mcpSource(root: string): string | undefined {
  try {
    const manifest = createRequire(path.join(root, "package.json")).resolve("surfacent-mcp/package.json");
    const { bin } = JSON.parse(fs.readFileSync(manifest, "utf8")) as { bin?: Record<string, string> };
    const entry = bin?.["surfacent-mcp"];
    return entry ? fs.realpathSync(path.resolve(path.dirname(manifest), entry)) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Adds surfacent to .mcp.json at the project root (the nearest folder with a
 * .git, else the Vite root). Leaves an existing entry and the other servers
 * alone. Skipped in surfacent's own repo, which runs the server from source.
 */
function addMcpConfig(root: string, port: number, log: (message: string) => void) {
  if (mcpSource(root)) return;
  const file = path.join(projectRoot(root), ".mcp.json");
  let config: { mcpServers?: Record<string, unknown> } = {};
  try {
    if (fs.existsSync(file)) config = JSON.parse(fs.readFileSync(file, "utf8")) as typeof config;
  } catch {
    log(`surfacent: ${file} isn't valid JSON, so the MCP server wasn't added to it.`);
    return;
  }
  if (config.mcpServers?.surfacent) return;
  const args = ["-y", "surfacent", "mcp", ...(port === 4848 ? [] : ["--port", String(port)])];
  config.mcpServers = { ...config.mcpServers, surfacent: { command: "npx", args } };
  fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  log(`surfacent: added the MCP server to ${path.relative(process.cwd(), file) || file}.`);
}

function projectRoot(root: string): string {
  for (let dir = root; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, ".git"))) return dir;
    if (path.dirname(dir) === dir) return root;
  }
}

/** A path to paste in a shell: `~/…` under the home directory, quoted only when it needs it. */
function shellPath(file: string): string {
  const safe = (value: string) => /^[\w@%+=:,./-]+$/.test(value);
  const home = `${os.homedir()}/`;
  if (file.startsWith(home) && safe(file.slice(home.length))) return `~/${file.slice(home.length)}`;
  return safe(file) ? file : `'${file.replace(/'/g, "'\\''")}'`;
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk: Buffer) => {
      data += chunk;
    });
    req.on("end", () => resolve(data || "{}"));
    req.on("error", reject);
  });
}

function readOptions(file: string): PluginBlockOptions {
  const options = pluginOptions(fs.readFileSync(file, "utf8"));
  if (!options) throw new Error(`No surfacent @plugin block in ${file}`);
  return options;
}

/**
 * Merges `@plugin` options (already named and normalized by the toolbar) into
 * the block: each where it's written, the new ones at the end. The rest of it,
 * comments too, stays as it is.
 */
function writeOptions(file: string, updates: Record<string, unknown>): PluginBlockOptions {
  const source = fs.readFileSync(file, "utf8");
  const options = pluginOptions(source);
  if (!options) throw new Error(`No surfacent @plugin block in ${file}`);
  const added: string[] = [];
  for (const [key, value] of Object.entries(updates)) {
    const text = String(value);
    if (!OPTION_KEY.test(key) || !OPTION_VALUE.test(text)) throw new Error(`Invalid option ${key}: ${text}`);
    if (!(key in options)) added.push(`  ${key}: ${text};\n`);
    options[key] = text;
  }
  fs.writeFileSync(
    file,
    source.replace(PLUGIN_BLOCK, (_, plugin: string, _quote, block: string) => {
      const body = block.slice(1, -1).trimEnd();
      const written = body.replace(OPTION, (match, key?: string, colon?: string) => (key && key in updates ? `${key}${colon}${options[key]}` : match));
      const closed = /(?:^|;)\s*$/.test(body.replace(/\/\*[\s\S]*?\*\//g, ""));
      return `${plugin}${block === ";" ? " " : ""}{${written}${closed ? "" : ";"}\n${added.join("")}}`;
    }),
  );
  return options;
}

function read(file: string): string | null {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether a CSS file loads surfacent's plugin. */
function carriesPlugin(file: string): boolean {
  return PLUGIN_BLOCK.test(read(file) ?? "");
}

/** Whether Vite shows its error overlay, as its client reads `server.hmr`: unless `overlay` is false. */
function viteOverlay(hmr: boolean | HmrOptions | undefined): boolean {
  return typeof hmr !== "object" || hmr.overlay !== false;
}

/**
 * Vite's resolvers for the files a CSS names, made as Tailwind's Vite plugin
 * makes them: the project's aliases, and a package's `style` entry for a
 * stylesheet.
 */
function viteResolvers(config: ResolvedConfig): Resolvers {
  const ssr = config.build.ssr !== false && config.build.ssr !== undefined;
  const stylesheets = config.createResolver({
    ...config.resolve,
    extensions: [".css"],
    mainFields: ["style"],
    conditions: ["style", "development|production"],
    tryIndex: false,
    preferRelative: true,
  });
  const modules = config.createResolver(config.resolve);
  return {
    css: fromFolder((id, importer) => stylesheets(id, importer, false, ssr), (file) => file.endsWith(".css")),
    js: fromFolder((id, importer) => modules(id, importer, false, ssr), (file) => !file.endsWith(".css")),
  };
}

/** A Vite resolver called from the folder an import is in, as Tailwind calls it: an absolute path that `accepts` takes, or nothing. */
function fromFolder(resolve: (id: string, importer: string) => Promise<string | undefined>, accepts: (file: string) => boolean): Resolvers["css"] {
  return async (id, base) => {
    // Vite resolves from the file that imports: any file in that folder.
    const resolved = await resolve(id, path.join(base, "__placeholder__.ts"));
    if (!resolved || resolved === id) return undefined;
    const file = resolved.startsWith(".") ? path.resolve(base, resolved) : resolved;
    return path.isAbsolute(file) && accepts(file) ? file : undefined;
  };
}

/** A file's tokens as one text, to tell whether they changed. */
function tokenKeys(found: FoundToken[]): string {
  return found
    .map(({ aspect, token }) => `${aspect.key} ${token}`)
    .sort()
    .join("\n");
}

/** Whether `file` is `folder` or below it. */
function within(folder: string, file: string): boolean {
  const relative = path.relative(folder, file);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/** The lines around a diagnostic, for the overlay. */
function frame({ file, line, column }: Diagnostic): string {
  const lines = read(file)?.split("\n") ?? [];
  const width = String(line + 1).length;
  const shown: string[] = [];
  for (let number = Math.max(1, line - 1); number <= Math.min(lines.length, line + 1); number++) {
    shown.push(`${String(number).padStart(width)} | ${lines[number - 1]}`);
    if (number === line) shown.push(`${" ".repeat(width)} | ${" ".repeat(column - 1)}^`);
  }
  return shown.join("\n");
}
