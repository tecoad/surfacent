// The browser tests: what the attributes do, measured by the computed style
// through the real pipeline: Tailwind, surfacent's Tailwind plugin (the values
// at rest) and surfacent's Vite plugin, which adds the CSS of every prefixed
// token it finds in the Vite root, this folder. `npm run test:browser`.

import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { surfacent } from "../../../tool/vite.ts";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root,
  // Vite's cache with the repo's, so this folder holds only the tests.
  cacheDir: fileURLToPath(new URL("../../../../node_modules/.vite/browser-tests", import.meta.url)),
  // The lint's errors go to the terminal only: on the page, Vite's overlay
  // would cover the elements the tests point at. Said to the plugin itself,
  // since vitest sets `server.hmr` to false over this config's.
  plugins: [tailwindcss(), surfacent({ css: "fixtures/main.css", mcpConfig: false, overlay: false })],
  test: {
    include: ["**/*.test.ts"],
    setupFiles: ["./setup.ts"],
    // One file at a time: emulated media (a dark system, print, forced colors) is the whole page's.
    fileParallelism: false,
    // CI's machines take twice as long as a laptop, and a sweep over every dimmer some 20s there.
    testTimeout: 60_000,
    browser: {
      enabled: true,
      headless: true,
      // The Chrome installed on the machine: nothing to download. With no GPU
      // (CI), it's to draw WebGL in software, which it's giving up doing unasked.
      provider: playwright({ launchOptions: { channel: "chrome", args: ["--enable-unsafe-swiftshader"] } }),
      instances: [{ browser: "chromium" }],
      // helpers.ts puts every test back to this size.
      viewport: { width: 1024, height: 768 },
      screenshotFailures: false,
    },
  },
});
