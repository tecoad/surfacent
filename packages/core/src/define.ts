import type { Aspect, AspectDefinition } from "./types.ts";

/** Validates an aspect and fills in its attribute (`data-<key>`) and defaults. */
export function defineAspect(definition: AspectDefinition): Aspect {
  if (!/^[a-z][a-z0-9-]*$/.test(definition.key)) {
    throw new Error(`[surfacent] Invalid aspect key "${definition.key}"`);
  }
  if (!definition.values.length) {
    throw new Error(`[surfacent] Aspect "${definition.key}" needs at least one value`);
  }
  if (definition.defaultValue !== undefined && !definition.values.some((option) => option.value === definition.defaultValue)) {
    throw new Error(`[surfacent] Aspect "${definition.key}" default "${definition.defaultValue}" isn't one of its values`);
  }
  if (definition.switchValue !== undefined && !definition.values.some((option) => option.value === definition.switchValue)) {
    throw new Error(`[surfacent] Aspect "${definition.key}" switch "${definition.switchValue}" isn't one of its values`);
  }
  if (
    definition.switchOffValue !== undefined &&
    (definition.switchValue === undefined ||
      definition.switchOffValue === definition.switchValue ||
      !definition.values.some((option) => option.value === definition.switchOffValue))
  ) {
    throw new Error(`[surfacent] Aspect "${definition.key}" switch-off value "${definition.switchOffValue}" must be one of its values other than its switch`);
  }
  if (definition.switchValue !== undefined && definition.multiple) {
    throw new Error(`[surfacent] Aspect "${definition.key}" can't have a switch value: its values already combine`);
  }
  if (definition.multiple && definition.modifiers?.length) {
    throw new Error(`[surfacent] Aspect "${definition.key}" can't have modifiers: its values already combine`);
  }
  if (definition.modifiersAlone && !definition.modifiers?.length) {
    throw new Error(`[surfacent] Aspect "${definition.key}" lets modifiers stand alone but has none`);
  }
  const grouped = new Set<string>();
  for (const group of definition.modifierGroups ?? []) {
    for (const value of group.values) {
      if (!definition.modifiers?.some((option) => option.value === value)) {
        throw new Error(`[surfacent] Modifier group "${group.label}" of "${definition.key}" names "${value}", which isn't one of its modifiers`);
      }
      if (grouped.has(value)) throw new Error(`[surfacent] Modifier "${value}" of "${definition.key}" is in two groups`);
      grouped.add(value);
    }
    if (group.noneLabel !== undefined && !group.ordered) {
      throw new Error(`[surfacent] Modifier group "${group.label}" of "${definition.key}" has a none label but isn't ordered`);
    }
    for (const value of group.appliesTo ?? []) {
      if (!definition.values.some((option) => option.value === value)) {
        throw new Error(`[surfacent] Modifier group "${group.label}" of "${definition.key}" applies to "${value}", which isn't one of its values`);
      }
    }
  }
  // Every public name says which aspect it belongs to.
  for (const name of Object.keys(definition.variables ?? {})) {
    if (!name.startsWith(`--${definition.key}-`)) throw new Error(`[surfacent] Variable "${name}" of "${definition.key}" must be named --${definition.key}-<name>`);
  }
  for (const setting of definition.settings ?? []) {
    if (!setting.key.startsWith(`${definition.key}-`)) throw new Error(`[surfacent] Setting "${setting.key}" of "${definition.key}" must be named ${definition.key}-<name>`);
    if (!(setting.min <= setting.default && setting.default <= setting.max)) {
      throw new Error(`[surfacent] Setting "${setting.key}" default is out of range`);
    }
    if (setting.options && (setting.min !== 0 || setting.max !== setting.options.length - 1 || setting.step !== 1)) {
      throw new Error(`[surfacent] Setting "${setting.key}" picks an option by index: min 0, max ${setting.options.length - 1}, step 1`);
    }
  }
  for (const field of definition.colorFields ?? []) {
    for (const key of Object.values(field.channels)) {
      if (!definition.settings?.some((setting) => setting.key === key)) {
        throw new Error(`[surfacent] Color field "${field.key}" names "${key}", which isn't a setting of "${definition.key}"`);
      }
    }
  }
  for (const field of definition.rangeFields ?? []) {
    for (const key of Object.values(field.ends)) {
      if (!definition.settings?.some((setting) => setting.key === key)) {
        throw new Error(`[surfacent] Range field "${field.key}" names "${key}", which isn't a setting of "${definition.key}"`);
      }
    }
  }
  return Object.freeze({
    ...definition,
    settings: definition.settings ?? [],
    colorFields: definition.colorFields ?? [],
    rangeFields: definition.rangeFields ?? [],
    variables: definition.variables ?? {},
    strictTheme: definition.strictTheme ?? [],
    modifiers: definition.modifiers ?? [],
    modifierGroups: definition.modifierGroups ?? [],
    utilityHooks: definition.utilityHooks ?? {},
    attribute: `data-${definition.key}`,
  });
}
