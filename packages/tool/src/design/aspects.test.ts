import { afterEach, describe, expect, it } from "vitest";
import { pageAspects, pageSettings } from "./aspects";
import { panelGroups } from "./design-panels";
import { LIVE_ATTRIBUTE } from "./live";
import { settingsPrompt } from "./prompt";
import { lintNotes } from "./runtime-notes";
import { clearOverrides, readPersisted, readVars } from "./setting-values";

/** The page's CSS, as the plugin writes it for a block that names the material ice. */
const NAMED = `:root { --_material-named: material-ice-clarity material-ice-blur; --config-material-ice-clarity: 1; --config-material-ice-blur: 2px; }
@layer base { [data-material~="glass"] { --_material-clarity: 1; } [data-material~="ice"] { --_material-clarity: 1; } }`;

function page(css: string) {
  document.head.innerHTML = `<style>${css}</style>`;
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute(LIVE_ATTRIBUTE);
});

const materials = () => pageAspects().find((aspect) => aspect.key === "material")!.values.map((option) => option.value);
const ice = () => pageSettings().filter((setting) => setting.key.startsWith("material-ice-")).map((setting) => setting.key);

describe("the values a page names", () => {
  it("are the attribute's own, beside the one they're like, with their settings", () => {
    expect(materials()).toEqual(["glass", "liquid", "solid"]);
    expect(ice()).toEqual([]);
    page(NAMED);
    expect(materials()).toEqual(["glass", "ice", "liquid", "solid"]);
    expect(ice()).toEqual(["material-ice-clarity", "material-ice-blur"]);
    // The same ones until the names change, so what's kept by aspect holds.
    expect(pageAspects()).toBe(pageAspects());
    page(":root { --_material-named: material-frost-blur; }");
    expect(materials()).toEqual(["glass", "frost", "liquid", "solid"]);
  });

  it("aren't read again while a setting moves", () => {
    page(NAMED);
    expect(materials()).toContain("ice");
    document.documentElement.setAttribute(LIVE_ATTRIBUTE, "");
    page("");
    expect(materials()).toContain("ice");
    document.documentElement.removeAttribute(LIVE_ATTRIBUTE);
    expect(materials()).not.toContain("ice");
  });

  it("have their settings in the panel, read from the page, saved and undone like the others", () => {
    page(NAMED);
    const labels = panelGroups("surface")
      .find(({ group }) => group === "Material")!
      .entries.map((entry) => ("setting" in entry ? entry.setting.label : null));
    expect(labels).toEqual(["Clarity", "Glass clarity", "Glass blur", "Glass bend", "Liquid clarity", "Liquid blur", "Liquid bend", "Ice clarity", "Ice blur"]);
    document.documentElement.style.setProperty("--config-material-ice-blur", "5px");
    expect(readVars()["material-ice-blur"]).toBe(5);
    expect(readPersisted()["material-ice-blur"]).toBe(2);
    clearOverrides();
    expect(readVars()["material-ice-blur"]).toBe(2);
    expect(settingsPrompt({ "material-ice-blur": 5, "material-ice-shine": 1 })).toMatch(/^ {2}material-ice-blur: 5;$/m);
    expect(settingsPrompt({ "material-ice-shine": 1 })).not.toContain("ice");
  });

  it("aren't problems on the page, and one it doesn't name is", () => {
    page(NAMED);
    document.body.innerHTML = '<div data-material="ice"></div><div data-material="frost"></div>';
    const [named, unknown] = document.body.children;
    expect(lintNotes(named!)).toEqual([]);
    expect(lintNotes(unknown!)).toEqual([expect.stringContaining('"frost" isn\'t a value. Use glass, ice, liquid or solid, or name it in the @plugin block, like "material-frost-clarity"')]);
  });
});
