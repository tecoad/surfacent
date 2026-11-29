import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/inter";
import "../index.css";
// data-blank's outline, the composer's helper, which the drafts share.
import "../composer/composer.css";
import { DemoToolbar } from "../toolbar";
import Demo2 from "./Demo2";
import "./demo2.css";

// Editing the page re-runs this module; reuse the root instead of mounting a second app.
const root: Root = import.meta.hot?.data.root ?? createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.data.root = root;

root.render(
  <StrictMode>
    <Demo2 />
    {import.meta.env.DEV && <DemoToolbar appName="Demo 2" />}
  </StrictMode>,
);
