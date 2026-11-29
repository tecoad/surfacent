// A setting's label in the design panel, with its description on hover
// (surfacent-ui's LabelTip): the tooltip's trigger is the label itself, so it
// must be named by its text and reachable from the keyboard, where the
// description shows on focus. ui-sdk checks the name in development and warns
// when there's none.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LabelTip } from "surfacent-ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe("a setting's label with a description", () => {
  it("is a trigger named by its text, reachable from the keyboard and described by the tooltip: ui-sdk has nothing to warn about", async () => {
    const warn = vi.spyOn(console, "warn");
    await act(async () => root.render(createElement(LabelTip, { text: "Ground", help: "The tone of the page, at each end of the dimmer." })));
    // ui-sdk checks the trigger's name after it mounts.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    const trigger = host.querySelector<HTMLElement>('[data-slot="tooltip-trigger"]')!;
    expect(warn.mock.calls.flat().filter((message) => String(message).includes("[ui-sdk]"))).toEqual([]);
    expect(trigger.localName).toBe("button");
    expect(trigger.textContent).toBe("Ground");
    expect(trigger.tabIndex).toBe(0);
    const description = document.getElementById(trigger.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toBe("The tone of the page, at each end of the dimmer.");
  });

  it("is just the label without one", async () => {
    await act(async () => root.render(createElement(LabelTip, { text: "Ground" })));
    expect(host.innerHTML).toBe('<span class="truncate">Ground</span>');
  });
});
