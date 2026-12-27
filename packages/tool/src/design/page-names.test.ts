import { afterEach, expect, it, vi } from "vitest";
import { pageAspects } from "./aspects";
import { previewTry } from "./preview";

afterEach(() => {
  vi.restoreAllMocks();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

it("reads the names the page's CSS gives again only once that CSS changes: not for a preview, whose restyle it would force", () => {
  const read = vi.spyOn(window, "getComputedStyle");
  pageAspects();
  pageAspects();
  const before = read.mock.calls.length;
  const element = document.createElement("div");
  element.setAttribute("data-surface", "flat hover:up");
  document.body.append(element);
  previewTry(element, "surface", ["hover:up"]);
  previewTry(element);
  pageAspects();
  expect(read).toHaveBeenCalledTimes(before);
  const style = document.createElement("style");
  document.head.append(style);
  pageAspects();
  expect(read).toHaveBeenCalledTimes(before + 1);
  style.textContent = "p { color: red; }";
  pageAspects();
  expect(read).toHaveBeenCalledTimes(before + 2);
  pageAspects();
  expect(read).toHaveBeenCalledTimes(before + 2);
});
