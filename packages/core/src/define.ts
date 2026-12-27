import { formatWord, moveWords, parseAttribute, parseWord, restWords } from "./syntax.ts";
import type { Aspect, AspectDefinition } from "./types.ts";

/**
 * A value, suffix or move: lowercase letters, digits and dots, in parts joined
 * by hyphens (`raised`, `0.25`, `up`). Nothing that splits an attribute: spaces
 * part tokens, colons prefixes and slashes shares.
 */
const NAME = /^[a-z0-9.]+(?:-[a-z0-9.]+)*$/;

/**
 * The internal variable holding what an element with the aspect eases there,
 * which the one transition reads: `--_surface-eases`. Not inherited, so each
 * element eases only what its own attributes ease.
 */
export function easesVariable(key: string): string {
  return `--_${key}-eases`;
}

/**
 * The internal variable an aspect paints its text color through when it keeps
 * the color around it without a value (`color` in keepsAround):
 * `--_surface-color`. A registered color, not inherited, whose initial value
 * is currentcolor (transitionRules()), eased in color's place. The aspect sets
 * it where it paints an ink of its own; elsewhere it's currentcolor, the color
 * around the element, which the text follows on every frame, and a return to
 * no value eases back to it. Easing `color` itself there would trail the color
 * around it in Chrome, which eases an inherited color after its parent's on a
 * link, inside one, or through a color-mix() with currentColor. Give it a
 * color or currentcolor, never a color-mix() of both: that doesn't ease.
 */
export function keptColor(key: string): string {
  return `--_${key}-color`;
}

/**
 * What an element with the aspect eases, as the transition names it: what the
 * aspect eases, a paint worked out from numbers through them (easesThrough),
 * its text color through keptColor() where it keeps it from around it, and,
 * where none of its values applies (`applies` false), nothing else it keeps
 * from around it: that follows what's around it there.
 */
export function easedProperties(
  { key, eases, keepsAround, easesThrough }: Pick<Aspect, "key" | "eases" | "keepsAround" | "easesThrough">,
  applies: boolean,
): string[] {
  return eases.flatMap((property) => {
    const through = easesThrough[property] ?? [];
    if (!keepsAround.includes(property)) return through.length ? through : [property];
    if (property === "color") return [keptColor(key), ...through];
    return applies ? [property] : [];
  });
}

/** Validates an aspect and fills in its attribute (`data-<key>`) and defaults. */
export function defineAspect(definition: AspectDefinition): Aspect {
  const { key, moves } = definition;
  if (!/^[a-z][a-z0-9-]*$/.test(key)) {
    throw new Error(`[surfacent] Invalid aspect key "${key}"`);
  }
  if (!definition.values.length) {
    throw new Error(`[surfacent] Aspect "${key}" needs at least one value`);
  }
  const values = definition.values.map((option) => option.value);
  const suffixes = (definition.suffixes ?? []).map((option) => option.value);
  const names: Record<string, string[]> = {
    value: values,
    suffix: suffixes,
    move: (moves?.values ?? []).map((option) => option.value),
    "move suffix": (moves?.suffixes ?? []).map((option) => option.value),
  };
  for (const [kind, list] of Object.entries(names)) {
    for (const [index, name] of list.entries()) {
      if (!NAME.test(name)) throw new Error(`[surfacent] The ${kind} "${name}" of "${key}" must be lowercase letters, digits and dots, in parts joined by hyphens`);
      if (list.indexOf(name) !== index) throw new Error(`[surfacent] The ${kind} "${name}" of "${key}" is listed twice`);
    }
  }
  for (const [field, value] of [
    ["default", definition.defaultValue],
    ["rest default", definition.restDefault],
    ["switch", definition.switchValue],
  ] as const) {
    if (value !== undefined && !values.includes(value)) throw new Error(`[surfacent] Aspect "${key}" ${field} "${value}" isn't one of its values`);
  }
  if (
    definition.switchOffValue !== undefined &&
    (definition.switchValue === undefined || definition.switchOffValue === definition.switchValue || !values.includes(definition.switchOffValue))
  ) {
    throw new Error(`[surfacent] Aspect "${key}" switch-off value "${definition.switchOffValue}" must be one of its values other than its switch`);
  }
  if (definition.named !== undefined) {
    const { named } = definition;
    if (!values.includes(named)) throw new Error(`[surfacent] Aspect "${key}" named values are like "${named}", which isn't one of its values`);
    if (!definition.settings?.some((setting) => setting.key.startsWith(`${key}-${named}-`))) {
      throw new Error(`[surfacent] Aspect "${key}" lets an app name values like "${named}" by its settings, but "${named}" has none: name them ${key}-${named}-<name>`);
    }
    // A name can be any word, which a suffix or a move could then read as.
    if (suffixes.length || moves) throw new Error(`[surfacent] Aspect "${key}" lets an app name values, so it can't have suffixes or moves`);
  }
  if (definition.suffixesAlone && !suffixes.length) {
    throw new Error(`[surfacent] Aspect "${key}" lets suffixes stand alone but has none`);
  }
  if (definition.inStates === "suffixes" && !definition.suffixesAlone) {
    throw new Error(`[surfacent] "${key}" offers only its suffixes in states, so they must stand alone: set suffixesAlone`);
  }

  const grouped = new Set<string>();
  for (const group of definition.suffixGroups ?? []) {
    for (const value of group.values) {
      if (!suffixes.includes(value)) {
        throw new Error(`[surfacent] Suffix group "${group.label}" of "${key}" names "${value}", which isn't one of its suffixes`);
      }
      if (grouped.has(value)) throw new Error(`[surfacent] Suffix "${value}" of "${key}" is in two groups`);
      grouped.add(value);
    }
    if (group.noneLabel !== undefined && !group.ordered) {
      throw new Error(`[surfacent] Suffix group "${group.label}" of "${key}" has a none label but isn't ordered`);
    }
    if (group.appliesTo?.length === 0) {
      throw new Error(`[surfacent] Suffix group "${group.label}" of "${key}" applies to no value: omit appliesTo to apply to all`);
    }
    for (const value of group.appliesTo ?? []) {
      if (!values.includes(value)) {
        throw new Error(`[surfacent] Suffix group "${group.label}" of "${key}" applies to "${value}", which isn't one of its values`);
      }
    }
  }
  if (moves) {
    if (!moves.values.length) throw new Error(`[surfacent] Aspect "${key}" has moves but lists none`);
    // Without `/`, a move goes this share of its distance: a whole percentage, as `/` writes one.
    if (!Number.isInteger(moves.share) || moves.share < 0 || moves.share > 100) {
      throw new Error(`[surfacent] The share the moves of "${key}" travel without "/" must be a whole percentage from 0 to 100`);
    }
  }
  // Every public name says which aspect it belongs to.
  for (const name of Object.keys(definition.variables ?? {})) {
    if (!name.startsWith(`--${key}-`)) throw new Error(`[surfacent] Variable "${name}" of "${key}" must be named --${key}-<name>`);
  }
  // What it eases is what it paints: CSS properties, each once.
  const eases = definition.eases ?? [];
  for (const [index, name] of eases.entries()) {
    if (!/^[a-z]+(?:-[a-z]+)*$/.test(name)) {
      throw new Error(
        `[surfacent] "${name}" in what "${key}" eases isn't a CSS property: ease what the aspect paints, never a variable other values are computed from`,
      );
    }
    if (eases.indexOf(name) !== index) throw new Error(`[surfacent] "${name}" is listed twice in what "${key}" eases`);
  }
  // What it keeps from around it without a value is some of what it eases, each once.
  const keepsAround = definition.keepsAround ?? [];
  for (const [index, name] of keepsAround.entries()) {
    if (!eases.includes(name)) throw new Error(`[surfacent] "${name}", which "${key}" keeps from around it, isn't one of what it eases`);
    if (keepsAround.indexOf(name) !== index) throw new Error(`[surfacent] "${name}" is listed twice in what "${key}" keeps from around it`);
  }
  // A paint eased through internal variables is one it eases.
  const easesThrough = definition.easesThrough ?? {};
  for (const [paint, numbers] of Object.entries(easesThrough)) {
    if (!eases.includes(paint)) throw new Error(`[surfacent] "${paint}", which "${key}" eases through internal variables, isn't one of what it eases`);
    for (const name of numbers) {
      if (!/^--_[a-z]+-[a-z]+(?:-[a-z]+)*$/.test(name)) throw new Error(`[surfacent] "${name}", which "${paint}" of "${key}" eases through, must be an internal variable, --_<aspect>-<name>`);
    }
  }
  for (const setting of definition.settings ?? []) {
    if (!setting.key.startsWith(`${key}-`)) throw new Error(`[surfacent] Setting "${setting.key}" of "${key}" must be named ${key}-<name>`);
    if (!(setting.min <= setting.default && setting.default <= setting.max)) {
      throw new Error(`[surfacent] Setting "${setting.key}" default is out of range`);
    }
    if (setting.options && (setting.min !== 0 || setting.max !== setting.options.length - 1 || setting.step !== 1)) {
      throw new Error(`[surfacent] Setting "${setting.key}" picks an option by index: min 0, max ${setting.options.length - 1}, step 1`);
    }
  }
  for (const field of definition.colorFields ?? []) {
    for (const channel of Object.values(field.channels)) {
      if (!definition.settings?.some((setting) => setting.key === channel)) {
        throw new Error(`[surfacent] Color field "${field.key}" names "${channel}", which isn't a setting of "${key}"`);
      }
    }
  }
  for (const field of definition.rangeFields ?? []) {
    for (const end of Object.values(field.ends)) {
      if (!definition.settings?.some((setting) => setting.key === end)) {
        throw new Error(`[surfacent] Range field "${field.key}" names "${end}", which isn't a setting of "${key}"`);
      }
    }
  }
  for (const field of definition.lightFields ?? []) {
    for (const part of Object.values(field.parts)) {
      if (!definition.settings?.some((setting) => setting.key === part)) {
        throw new Error(`[surfacent] Light field "${field.key}" names "${part}", which isn't a setting of "${key}"`);
      }
    }
    if (definition.settings?.find((setting) => setting.key === field.parts.direction)?.unit !== "deg") {
      throw new Error(`[surfacent] Light field "${field.key}": its direction, "${field.parts.direction}", is in degrees (unit "deg")`);
    }
  }
  // Where a value applies, the element eases all of it, what it keeps from
  // around it elsewhere too; where none does, the rest (transitionRules()).
  // The text color eases in both, so it needs no rule of its own.
  const applied = easedProperties({ key, eases, keepsAround, easesThrough }, true).join(", ");
  const rules: Aspect["rules"] =
    applied === easedProperties({ key, eases, keepsAround, easesThrough }, false).join(", ")
      ? definition.rules
      : (value, context) => ({ ...definition.rules(value, context), [easesVariable(key)]: applied });
  const aspect: Aspect = Object.freeze({
    ...definition,
    rules,
    settings: definition.settings ?? [],
    colorFields: definition.colorFields ?? [],
    rangeFields: definition.rangeFields ?? [],
    lightFields: definition.lightFields ?? [],
    variables: definition.variables ?? {},
    strictTheme: definition.strictTheme ?? [],
    eases,
    keepsAround,
    easesThrough,
    suffixes: definition.suffixes ?? [],
    suffixGroups: definition.suffixGroups ?? [],
    utilityHooks: definition.utilityHooks ?? {},
    attribute: `data-${key}`,
  });
  // Every word reads back as itself and as nothing else: a value with a hyphen
  // can't also be another value with a suffix.
  const words = [...restWords(aspect), ...moveWords(aspect)];
  for (const [index, word] of words.entries()) {
    const read = parseWord(aspect, word);
    if (words.indexOf(word) !== index || !("value" in read) || formatWord(read.value) !== word) {
      throw new Error(`[surfacent] "${word}" of "${key}" reads more than one way: rename a value, a suffix or a move`);
    }
  }
  for (const preset of moves?.presets ?? []) {
    const { tokens, problems } = parseAttribute(aspect, preset.token);
    if (problems.length || tokens.length !== 1 || tokens[0].value.part !== "move") {
      throw new Error(`[surfacent] Preset "${preset.label}" of "${key}" must be one move after a prefix, like "hover:up"; not "${preset.token}"`);
    }
  }
  return aspect;
}
