// The toolbar talks to aspects only through surfacent-core's registry, so
// new aspects (corners, spacing…) show up in the picker, the settings panel and
// the prompts without UI changes.

import {
  aspects,
  intentClasses,
  settings,
  type AspectChanges,
  type RegisteredColorField,
  type RegisteredRangeField,
  type RegisteredSetting,
} from "surfacent-core";

export {
  agentGuide,
  aspects,
  colorFields,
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
export type { Aspect, AspectChanges,  ModifierGroup } from "surfacent-core";

/** A setting as the toolbar shows it: with the aspect that owns it. */
export type AspectSetting = RegisteredSetting;
/** Settings the toolbar edits as one color, with the aspect that owns them. */
export type ColorField = RegisteredColorField;
/** Settings the toolbar edits as one range (a low and a high end), with the aspect that owns them. */
export type RangeField = RegisteredRangeField;

/** An intent on an element: an aspect attribute (`data-surface="raised"`), or a class that switches one under a variant (`aria-selected:surface-raised`), with no value. */
export type IntentAttribute = { name: string; value?: string };

/** The intents on an element, in registry order, then the classes that switch them in a state: what the hover label shows. */
export function intentAttributes(element: Element): IntentAttribute[] {
  const attributes = aspects.flatMap((aspect) => {
    const value = element.getAttribute(aspect.attribute);
    return value === null ? [] : [{ name: aspect.attribute, value }];
  });
  const classes = typeof element.className === "string" ? element.className.split(/\s+/) : [];
  // Only under a variant: the class's last part, after the variants, is an intent class.
  const states = classes.filter((name) => name.includes(":") && intentClasses.has(name.slice(name.lastIndexOf(":") + 1)));
  return [...attributes, ...states.map((name) => ({ name }))];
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
