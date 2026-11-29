import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { surfacentSource } from "surfacent-tool/dev";
import { surfacent } from "surfacent-tool/vite";
import { defineConfig } from "vite";

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Five pages: /demo (the default: `/` redirects there), an app UI with the
// toolbar running on it; /demo2, its replacement in progress, a grid of cards
// to paint (`src/demo2/`); /suggest, a small screen before its migration, for
// trying suggestion mode; /composer, a two-column layout; and /toolbar (the
// playground, `src/playground/`), every part of the toolbar's UI in every state.
// surfacent-ui is a linked workspace package, so Vite only finds the ui-sdk
// parts it imports once its files load, and a late re-bundle can load a
// second copy of React. Listing them bundles everything in one pass.
const UI_SDK_PARTS = [
  "accordion",
  "agent",
  "button",
  "collapsible",
  "color-picker",
  "combobox",
  "field",
  "file-input",
  "input",
  "number-input",
  "popover",
  "primitive",
  "scroll-area",
  "segmented-control",
  "select",
  "slider",
  "switch",
  "tabs",
  "toggle",
  "toolbar",
  "tooltip",
];

export default defineConfig({
  // The toolbar from source (hot-reloaded), and the routes apps get from surfacent().
  plugins: [surfacentSource(), surfacent({ css: "src/index.css" }), react(), tailwindcss()],
  server: { port: 5287, strictPort: true },
  optimizeDeps: {
    include: [
      "react",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-dom",
      "react-dom/client",
      "lucide-react",
      "sugar-high",
      "@ui-sdk/core/color",
      ...UI_SDK_PARTS.map((part) => `@ui-sdk/react/${part}`),
      // The composer's Base UI parts, for the same reason.
      "@base-ui/react/button",
      "@base-ui/react/field",
      "@base-ui/react/slider",
      "@base-ui/react/switch",
    ],
  },
  build: {
    rolldownOptions: {
      input: {
        index: page("./index.html"),
        demo: page("./demo/index.html"),
        demo2: page("./demo2/index.html"),
        suggest: page("./suggest/index.html"),
        composer: page("./composer/index.html"),
        toolbar: page("./toolbar/index.html"),
      },
    },
  },
});
