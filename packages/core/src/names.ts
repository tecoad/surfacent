import type { Aspect, AspectSetting, AspectValue } from "./types.ts";

// Values an app names itself, for an aspect that takes them (`named`): a
// material of its own, by the settings it changes from the one it's like.
// `material-fog-blur: 30` in the `@plugin` block names the material fog, which
// is glass but for its blur. There's no list to keep: a name exists while the
// block has a setting of it.

/** A name an app can give: a word like the aspects' own, starting with a letter. */
const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** The settings of the value an aspect's named ones are like, by what follows its name: `blur` for `material-glass-blur`. */
function settingsLike({ key, named, settings }: Aspect): [part: string, setting: AspectSetting][] {
  const start = `${key}-${named}-`;
  return settings.filter((setting) => setting.key.startsWith(start)).map((setting) => [setting.key.slice(start.length), setting]);
}

/** `thick-fog` as the toolbar shows it: "Thick fog". */
const label = (name: string) => `${name[0]!.toUpperCase()}${name.slice(1).replaceAll("-", " ")}`;

/** Whether an app could name `word`: well formed, and not one of the aspect's own values. */
export function canName(aspect: Aspect, word: string): boolean {
  return aspect.named !== undefined && NAME.test(word) && !aspect.values.some(({ value }) => value === word);
}

/** The option that would name `word`: `material-fog-clarity`. */
export function namingOption(aspect: Aspect, word: string): string {
  return `${aspect.key}-${word}-${settingsLike(aspect)[0]![0]}`;
}

/** The setting a key is of a value the app names, like the one of the value it's like, or undefined: `material-fog-blur` is fog's blur. */
export function namedSetting(aspect: Aspect, key: string): { name: string; setting: AspectSetting } | undefined {
  if (aspect.named === undefined || !key.startsWith(`${aspect.key}-`)) return undefined;
  const rest = key.slice(aspect.key.length + 1);
  for (const [part, like] of settingsLike(aspect)) {
    const name = rest.slice(0, -part.length - 1);
    if (!rest.endsWith(`-${part}`) || !canName(aspect, name)) continue;
    const description = `${label(name)}'s own, in place of ${aspect.named}'s. ${like.description}`;
    return { name, setting: { ...like, key, label: `${label(name)} ${part}`, description } };
  }
  return undefined;
}

/**
 * The aspect with the values an app names, right after the one they're like,
 * and their settings: `keys` are the options of its `@plugin` block, or those
 * the plugin says it has (`namedVariable`). The aspect itself when they name
 * none.
 */
export function withNamed(aspect: Aspect, keys: Iterable<string>): Aspect {
  const found = [...new Set(keys)].flatMap((key) => namedSetting(aspect, key) ?? []);
  if (!found.length) return aspect;
  const values = [...new Set(found.map(({ name }) => name))].map(
    (name): AspectValue => ({
      value: name,
      label: label(name),
      when: "Where the app already uses it: it's one of its own.",
      description: `The app's own, named in its \`@plugin\` block: ${aspect.named}, but for what it sets there.`,
    }),
  );
  const like = aspect.values.findIndex(({ value }) => value === aspect.named) + 1;
  return Object.freeze({
    ...aspect,
    values: [...aspect.values.slice(0, like), ...values, ...aspect.values.slice(like)],
    settings: [...aspect.settings, ...found.map(({ setting }) => setting)],
  });
}

/** The internal variable on :root that lists the options naming an aspect's values, for the toolbar: `--_material-named`. */
export function namedVariable(aspect: Aspect): string {
  return `--_${aspect.key}-named`;
}
