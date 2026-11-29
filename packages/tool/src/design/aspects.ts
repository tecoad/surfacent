// The toolbar talks to aspects only through surfacent-core's registry, so
// new aspects (corners, spacing…) show up in the picker, the settings panel and
// the prompts without UI changes.

import {
  aspects,
  settings,
  type AspectChanges,
  type RegisteredColorField,
  type RegisteredLightField,
  type RegisteredRangeField,
  type RegisteredSetting,
} from "surfacent-core";

export {
  agentGuide,
  aspects,
  colorFields,
  lightFields,
  rangeFields,
  cssValue,
  DIMMER,
  GROUND,
  LIGHT_FILL_L,
  settingVar,
  STRICT,
  strictTheme,
  describeChanges,
  inspectElement,
  migrationPrompt,
  normalizeSetting,
  settingFromCss,
  settings,
} from "surfacent-core";
export type { Aspect, AspectChanges } from "surfacent-core";

/** A setting as the toolbar shows it: with the aspect that owns it. */
export type AspectSetting = RegisteredSetting;
/** Settings the toolbar edits as one color, with the aspect that owns them. */
export type ColorField = RegisteredColorField;
/** Settings the toolbar edits as one range (a low and a high end), with the aspect that owns them. */
export type RangeField = RegisteredRangeField;
/** Settings the toolbar edits as one light (its direction, distance and strength), with the aspect that owns them. */
export type LightField = RegisteredLightField;

/** An intent on an element: an aspect's attribute and its whole value, prefixed tokens included (`data-surface="flat md:sunken"`). */
export type IntentAttribute = { name: string; value: string };

/** The intents on an element, in registry order: what the hover label shows. */
export function intentAttributes(element: Element): IntentAttribute[] {
  return aspects.flatMap((aspect) => {
    const value = element.getAttribute(aspect.attribute);
    return value === null ? [] : [{ name: aspect.attribute, value }];
  });
}

/** `changes` with `updates` applied, by aspect key: `undefined` drops an aspect's change. */
export function withChanges(changes: AspectChanges | null | undefined, updates: Record<string, string | null | undefined>): AspectChanges {
  const next: AspectChanges = { ...changes };
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return next;
}

export function hasChanges(changes: AspectChanges | null | undefined): changes is AspectChanges {
  return !!changes && Object.keys(changes).length > 0;
}

/** Settings grouped for display, in registry order. */
export function settingGroups(): Array<{ group: string; settings: AspectSetting[] }> {
  const groups = new Map<string, AspectSetting[]>();
  for (const setting of settings) {
    const list = groups.get(setting.group) ?? [];
    list.push(setting);
    groups.set(setting.group, list);
  }
  return [...groups].map(([group, list]) => ({ group, settings: list }));
}
