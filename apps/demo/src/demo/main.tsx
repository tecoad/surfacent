import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import "@fontsource-variable/geist-mono";
import "inter-ui/inter-variable-latin.css";
import "@fontsource-variable/instrument-sans/standard.css";
import "../index.css";
// Bends what a material shows along its edge (liquid and ice: index.css).
import "surfacent-material";
// data-blank's outline, which the cards share.
import "./blank.css";
import Demo from "./Demo";
import "./demo.css";

// Editing the page re-runs this module; reuse the root instead of mounting a second app.
const root: Root = import.meta.hot?.data.root ?? createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.data.root = root;

root.render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
