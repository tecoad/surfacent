import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { surfacentSource } from "surfacent-tool/dev";
import { surfacent } from "surfacent-tool/vite";
import { defineConfig } from "vite";

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Three pages: the demo at the root, a board of cards to paint with the toolbar
// running on it (`src/demo/`); /material (`src/material/`), what each material
// does at each level, drawn from the side; and /toolbar (the playground,
// `src/playground/`), every part of the toolbar's UI in every state.
// surfacent-ui is a linked workspace package, so Vite only finds the ui-sdk
// parts it imports once its files load, and a late re-bundle can load a
// second copy of React. Listing them bundles everything in one pass.
const UI_SDK_PARTS = [
  "accordion",
  "agent",
  "avatar",
  "button",
  "collapsible",
  "color-picker",
  "combobox",
  "field",
  "file-input",
  "input",
  "menu",
  "meter",
  "number-input",
  "popover",
  "primitive",
  "radio",
  "scroll-area",
  "segmented-control",
  "select",
  "separator",
  "shortcuts",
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
      // surfacent-ui's drawer, from Base UI, for the same reason.
      "@base-ui/react/drawer",
    ],
  },
  build: {
    rolldownOptions: {
      input: {
        index: page("./index.html"),
        material: page("./material/index.html"),
        toolbar: page("./toolbar/index.html"),
      },
    },
  },
});
