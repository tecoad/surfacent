// The design settings split across three of the drawer's tabs, by aspect
// group, each group a part of its tab. A group no panel names (a new aspect's)
// shows in the last one.

import { colorFields, lightFields, pageSettings, rangeFields, settingGroups, type AspectSetting, type ColorField, type LightField, type RangeField } from "./aspects";

/** A row of a panel: a setting, or a color, range or light field standing for the settings it's made of. */
export type PanelEntry = { setting: AspectSetting } | { color: ColorField } | { range: RangeField } | { light: LightField };

export type DesignPanelId = "surface" | "corners" | "rhythm";

export const DESIGN_PANELS: { id: DesignPanelId; title: string; label: string; groups: string[] }[] = [
  { id: "surface", title: "Surface", label: "Surface, color and material", groups: ["Surface", "Color", "Material"] },
  { id: "corners", title: "Corners", label: "Corners", groups: ["Corners"] },
  { id: "rhythm", title: "Rhythm", label: "Rhythm: density and text", groups: ["Density", "Text"] },
];

/**
 * A panel's setting groups on this page, in registry order. A color's channels show once,
 * as the color, a range's ends once, as the range, and a light's parts once,
 * as the light, where the first of them is.
 */
export function panelGroups(id: DesignPanelId): Array<{ group: string; entries: PanelEntry[] }> {
  const named = new Set(DESIGN_PANELS.flatMap((panel) => panel.groups));
  const last = DESIGN_PANELS[DESIGN_PANELS.length - 1]!;
  const own = DESIGN_PANELS.find((panel) => panel.id === id)!.groups;
  return settingGroups(pageSettings())
    .filter(({ group }) => own.includes(group) || (id === last.id && !named.has(group)))
    .map(({ group, settings }) => {
      const entries: PanelEntry[] = [];
      for (const setting of settings) {
        const color = colorFields.find((field) => Object.values(field.channels).includes(setting.key));
        const range = rangeFields.find((field) => Object.values(field.ends).includes(setting.key));
        const light = lightFields.find((field) => Object.values(field.parts).includes(setting.key));
        if (color) {
          if (!entries.some((entry) => "color" in entry && entry.color.key === color.key)) entries.push({ color });
        } else if (range) {
          if (!entries.some((entry) => "range" in entry && entry.range.key === range.key)) entries.push({ range });
        } else if (light) {
          if (!entries.some((entry) => "light" in entry && entry.light.key === light.key)) entries.push({ light });
        } else entries.push({ setting });
      }
      return { group, entries };
    });
}
