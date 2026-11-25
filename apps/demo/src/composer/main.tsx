import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import "@fontsource-variable/inter";
import "../index.css";
import { DemoToolbar } from "../toolbar";
import Composer from "./Composer";
import "./composer.css";

// Editing the page re-runs this module; reuse the root instead of mounting a second app.
const root: Root = import.meta.hot?.data.root ?? createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.data.root = root;

root.render(
  <StrictMode>
    <Composer />
    {import.meta.env.DEV && <DemoToolbar appName="Composer" />}
  </StrictMode>,
);
