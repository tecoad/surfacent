import { defineConfig } from "vitest/config";
import { UI_MODULE } from "./styles.ts";

// Unit tests for the toolbar's logic, in a simulated DOM (jsdom). The toolbar
// renders there too, without its UI stylesheet, which the dev plugin compiles
// (./dev.ts): jsdom applies no styles anyway.
export default defineConfig({
  define: {
    __VERSION__: JSON.stringify("test"),
  },
  plugins: [
    {
      name: "surfacent:ui-css-stand-in",
      resolveId: (id) => (id === UI_MODULE ? `\0${UI_MODULE}` : null),
      load: (id) => (id === `\0${UI_MODULE}` ? 'export const css = "";\nexport const properties = "";\n' : null),
    },
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
