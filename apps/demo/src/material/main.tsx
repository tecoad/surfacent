import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import "inter-ui/inter-variable-latin.css";
import "@fontsource-variable/geist-mono";
import "../index.css";
// Bends what a material shows along its edge (liquid and ice: index.css).
import "surfacent-material";
import Material from "./Material";

// Editing the page re-runs this module; reuse the root instead of mounting a second app.
const root: Root = import.meta.hot?.data.root ?? createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.data.root = root;

root.render(
  <StrictMode>
    <Material />
  </StrictMode>,
);
