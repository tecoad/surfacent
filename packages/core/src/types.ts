/** CSS-in-JS, the shape Tailwind's `addBase` takes: selectors and at-rules map to nested rules, properties to values. */
export interface CssRules {
  [selectorOrProperty: string]: string | CssRules;
}

/** One value, suffix or move of an aspect attribute, e.g. `raised`, `2` or `up`. */
export interface AspectValue {
  value: string;
  /** Short label shown in the picker. */
  label: string;
  /** What the value means, shown to people and agents. */
  description: string;
  /** When to pick it, and when not: for agents choosing intents (suggestions, migrations). */
  when: string;
  /** CSS color the picker shows as a swatch, for values that are colors. Can read the settings' CSS variables. */
  swatch?: string;
}

export interface AspectSetting {
  /** Globally unique: the `@plugin` option name, and the CSS variable `--config-<key>` on :root. */
  key: string;
  /** Settings group in the tool, usually the aspect label. */
  group: string;
  label: string;
  description: string;
  min: number;
  max: number;
  step: number;
  default: number;
  /** Appended to the number in CSS ("px", "rem"…). Omit for plain numbers. */
  unit?: string;
  /** Counted in steps of Tailwind's spacing scale (4px each at density 1), so density scales it. The toolbar shows it in pixels. */
  spacingSteps?: boolean;
  /** On or off (1 or 0), shown as a switch. Use min 0, max 1, step 1. */
  toggle?: boolean;
  /**
   * Named choices instead of a range, shown as segments. The value is the
   * chosen one's index (min 0, max the last index, step 1), and the CSS
   * variable holds its `css`, e.g. a duration and an easing.
   */
  options?: SettingOption[];
}

/** One named choice of a setting. */
export interface SettingOption {
  label: string;
  /** What the setting's CSS variable holds while it's chosen. */
  css: string;
}

/**
 * Suffixes that exclude one another, like a text's ink (`caption-muted` or
 * `caption-faint`): a value takes one suffix at most, and none is the
 * default. The toolbar offers a group's suffixes together, one on at most.
 */
export interface SuffixGroup {
  /** The group's name, like "Ink". */
  label: string;
  /** Its suffixes, in the order they're offered. */
  values: string[];
  /** The values they go with, like a surface's steps with raised and sunken. All of them when omitted; the toolbar shows the group only with those. */
  appliesTo?: string[];
  /** They form a scale, in this order, after none: the toolbar steps through it with − and + instead of chips. */
  ordered?: boolean;
  /** With `ordered`: what none reads as on the scale, like steps' "1". */
  noneLabel?: string;
}

/**
 * One word of an attribute, read: `raised-2` is the value raised with the
 * suffix 2, `up-2/50` the move up with the suffix 2 and a share of 50, and
 * `muted` the suffix muted alone, which keeps the value around it.
 */
export interface ParsedValue {
  /**
   * What the word sets. A move (only after a prefix) is a part of its own:
   * each situation sets one value and one move at most, and a prefix replaces
   * only the part it writes, so `raised hover:up` stays raised on hover.
   */
  part: "value" | "move";
  /** The value or the move; null for a suffix alone. */
  base: string | null;
  suffix: string | null;
  /** A move's share of its distance, 0 to 100, written after `/`. Null without one: the move's setting holds the default. */
  share: number | null;
}

/**
 * Values that only come after a prefix (`hover:up`) and move the element from
 * where it is, whatever its value says: a surface's up and down. Their
 * suffixes are the distance, and `/` the share of it the element moves.
 */
export interface AspectMoves {
  /** The part's name in the toolbar, like "Move". */
  label: string;
  /** The first toward the viewer, the second away (`up`, `down`): the toolbar's lift control counts the first as + and the second as −. */
  values: AspectValue[];
  /** What follows a move after a hyphen: a surface's levels (`up-2`). */
  suffixes: AspectValue[];
  /** The share of its distance a move travels without `/`, a whole percentage from 0 to 100: the same for every element. */
  share: number;
  /**
   * The selector an element must match for a move to apply: a surface's is
   * `:not(:disabled, [aria-disabled="true"], :disabled *, [aria-disabled="true"] *)`,
   * so nothing disabled moves, nor anything inside it.
   */
  when?: string;
  /** Common movements, as whole tokens (`hover:up`): where each move usually goes, for the lint's and the agents' examples. */
  presets: { label: string; token: string; description: string }[];
}

/** A setting together with the aspect that owns it. */
export interface RegisteredSetting extends AspectSetting {
  aspect: string;
}

/**
 * Settings that make one color together, as its OKLCH channels. The toolbar
 * edits them as one color field (hex, OKLCH or Display P3) instead of a slider
 * each, and saves them as the settings they are.
 */
export interface AspectColorField {
  /** Names the field, unique across aspects: `accent`. */
  key: string;
  /** Settings group, the one its settings are in. */
  group: string;
  label: string;
  description: string;
  /** Keys of the aspect's settings holding the color's OKLCH lightness, chroma and hue. */
  channels: { lightness: string; chroma: string; hue: string };
}

/**
 * Two settings that are a range's ends, like the ground's darkest and
 * lightest tone. The toolbar edits them as one slider with two thumbs.
 */
export interface AspectRangeField {
  /** Names the field, unique across aspects: `ground`. */
  key: string;
  /** Settings group, the one its settings are in. */
  group: string;
  label: string;
  description: string;
  /** Keys of the aspect's settings holding its low and high end. */
  ends: { min: string; max: string };
}

/**
 * Three settings that are one light together: the direction it comes from (in
 * degrees, counterclockwise from the right, round), how far it is and how
 * strong. The toolbar edits them as one pad: the light dragged around a
 * surface sets its direction and distance, a handle on it its strength.
 */
export interface AspectLightField {
  /** Names the field, unique across aspects: `light`. */
  key: string;
  /** Settings group, the one its settings are in. */
  group: string;
  label: string;
  description: string;
  /** Keys of the aspect's settings holding the light's direction (unit "deg"), its distance and its strength. */
  parts: { direction: string; distance: string; strength: string };
}

/** A light field together with the aspect that owns it. */
export interface RegisteredLightField extends AspectLightField {
  aspect: string;
}

/** A range field together with the aspect that owns it. */
export interface RegisteredRangeField extends AspectRangeField {
  aspect: string;
}

/** A color field together with the aspect that owns it. */
export interface RegisteredColorField extends AspectColorField {
  aspect: string;
}

/** Resolved setting values by key. */
export type SettingValues = Record<string, number>;

/** `@plugin` options as Tailwind parses them. */
export type PluginOptions = Record<string, unknown>;

export interface AspectCssContext {
  /** The aspect attribute, e.g. `data-surface`. */
  attribute: string;
  /** `[data-surface]` */
  selector: string;
  /** Selector for one token of the attribute, always a whole word among its tokens: `[data-surface~="raised-2"]`. */
  is: (word: string) => string;
  /**
   * A variable of Tailwind's theme as the project names it, to write it:
   * `--spacing`, or `--tw-spacing` with `prefix: tw` in the `@plugin` block.
   * To read one, write `--theme(--spacing)`: Tailwind resolves it.
   */
  theme: (name: string) => string;
  /** Resolved settings (light values). */
  settings: SettingValues;
}

/** What the agent must know to apply the aspect in source code. */
export interface AspectAgentRules {
  /** What the attribute replaces on the element, listed in prompts. Omit when it owns no classes. */
  replaces?: string;
  notes?: string[];
  /** What the plugin changes everywhere as soon as it's installed, before any attribute is set. */
  global?: string;
  /** How an existing interface's classes map to this aspect, for the migration prompt. */
  migrate?: string[];
  /** A `grep -E` pattern for the classes this aspect replaces: what's left to migrate. */
  find?: string;
}

/**
 * An aspect is one layer of Surfacent: surface, corners, spacing…
 *
 * It owns a single data attribute (`data-<key>`) whose tokens state an intent
 * ("this behaves as raised"), at rest and, behind Tailwind's variants, in
 * states and breakpoints (`raised hover:up md:sunken`); global settings that
 * tune how every intent renders; and the CSS that turns intents into styles.
 * The Tailwind plugin, the toolbar and the agent prompts only iterate over the
 * registry.
 */
export interface AspectDefinition {
  key: string;
  label: string;
  description: string;
  /** Why the aspect exists: what it replaces and the problem with that, for agents judging intents. */
  why: string;
  values: AspectValue[];
  /** Values form a scale, in this order: the picker shows a slider over them. */
  ordered?: boolean;
  /**
   * An app can name more values, each like this one but for the settings it
   * changes: with `glass`, `material-fog-blur: 30` in the `@plugin` block is
   * the material fog, `glass` with a blur of its own (names.ts). This value's
   * settings, `<key>-<value>-<name>`, are the ones a named value can have, and
   * `rules` takes any name.
   */
  named?: string;
  /**
   * Values paint what the element looks like, its fill, line and shadow (a
   * surface's positions): the picker shows each as a tile on a plane painted
   * like what the element sits on, the tile painted the way that value paints
   * this element there, read from the page.
   */
  tiles?: boolean;
  /**
   * Where it paints the element's fill and what's drawn inside its box, when
   * that isn't the box itself: a layer under the content (a sheet of glass, on
   * `::before`). What reads how an element looks reads it there.
   */
  layer?: "::before";
  /**
   * A value that stands apart from the others, e.g. corners' `concentric`: the
   * picker shows it as a switch, and the other values (a slider when ordered)
   * only while it's off.
   */
  switchValue?: string;
  /** With a switch value: what turning the switch off picks, e.g. corners' `1` (the base radius). */
  switchOffValue?: string;
  /**
   * What an element is without the attribute. The picker shows it when the
   * attribute isn't set, and picking it removes the attribute.
   */
  defaultValue?: string;
  /**
   * With a default, whether it's what this element is where it sits, read from
   * the page: always, without this. A surface is solid without data-material,
   * but one that's part of a sheet of glass is glass.
   */
  defaultHolds?: (element: Element) => boolean;
  /**
   * What the element is while its attribute has only prefixed tokens, like
   * corners' `concentric` (`data-corner="md:1"` follows the curve around it
   * below md). Without one, it keeps what comes from its context until a
   * prefix applies.
   */
  restDefault?: string;
  /**
   * What follows a value after a hyphen and adjusts it: a surface's steps
   * (`raised-2`), a color's tint (`red-tint`), a text's ink (`caption-muted`).
   * A value takes one suffix at most.
   */
  suffixes?: AspectValue[];
  /** Suffixes that exclude one another, and the values each group goes with. */
  suffixGroups?: SuffixGroup[];
  /**
   * A suffix can stand alone, without a value: the element keeps the value
   * around it and only the suffix applies (`data-text="muted"`).
   */
  suffixesAlone?: boolean;
  /**
   * What the toolbar offers in a state (hover, focus, invalid…): the whole
   * aspect when omitted. `"suffixes"`: only its suffixes, alone (a text's ink:
   * a state changes how text paints, never its size, which would move what's
   * around it); it needs `suffixesAlone`. `"none"`: nothing (a density: a
   * region keeps its spacing whatever state it's in; corners: a shape that
   * changes with a state is rare). `"conditions"`: the whole aspect, but only
   * in the states the element is in a while (invalid, selected, checked…), not
   * in an interaction (hover, focus, press), which only makes it react: a
   * color marks an error or a pick, not a pointer. The attribute still takes
   * any prefix: this is what the toolbar shows, and it still shows what the
   * source writes.
   */
  inStates?: "suffixes" | "none" | "conditions";
  /** Values that only come after a prefix and move the element from where it is: a surface's up and down. */
  moves?: AspectMoves;
  settings?: AspectSetting[];
  /** Settings that are the channels of one color, edited together as that color. */
  colorFields?: AspectColorField[];
  /** Settings that are a range's two ends, edited together as that range. */
  rangeFields?: AspectRangeField[];
  /** Settings that are one light's direction, distance and strength, edited together as that light. */
  lightFields?: AspectLightField[];
  /**
   * Public CSS variables a component reads, named `--<key>-<name>`, with what
   * each holds: `{ "--density-control": "The height of every control here." }`.
   * The aspect's CSS declares them. Everything else it declares is `--_*`
   * (internal) or `--config-*` (settings).
   */
  variables?: Record<string, string>;
  /**
   * Tailwind theme namespaces the aspect replaces, like `radius` for corners
   * (rounded-lg). The plugin's `strict` option turns them off, so their
   * classes can't come back: `color`, `radius`, `text`, `shadow`, `inset-shadow`.
   */
  strictTheme?: string[];
  /**
   * What the aspect paints that eases over surface-motion when a value
   * changes, a prefixed one taking effect: CSS properties, like a surface's
   * `background-color` or a corner's `border-radius`. Never a variable other
   * values are computed from: what sits on the element reads those, and would
   * restart its own easing on every frame. An element eases what its own
   * attributes ease, in one transition, so attributes on one element don't
   * replace each other's; what its classes change otherwise doesn't ease. None
   * under prefers-reduced-motion.
   */
  eases?: string[];
  /**
   * Of what it eases, what an element keeps from around it while none of the
   * aspect's values applies, inherited as without the attribute: a ghost's
   * text color, a color's ink and mark before its prefix applies. There it
   * follows what's around it frame by frame, where easing it would trail
   * behind it. The text color still eases a return to no value: the aspect
   * paints it through keptColor() (`color: var(--_surface-color)`), which it
   * sets where it paints an ink of its own and which is currentcolor, the
   * color around the element, everywhere else. Anything else kept eases only
   * where a value applies, so it comes back at once.
   */
  keepsAround?: string[];
  /**
   * Of what it eases, a paint worked out on every frame from internal
   * variables (registered, `--_<aspect>-<name>`), which ease in its place: a
   * surface's ink, from the tone it paints now and how much of its paint
   * shows; a text's ink, from its share of the full ink and its floor; and the
   * full ink inside an element that keeps the color around it, which text
   * there is worked out from. Worked out from what's painted on that frame, it
   * never disagrees with it, and text never eases across its fill when the
   * fill crosses the ink switch. Where it's also kept from around, it eases
   * through keptColor() too.
   */
  easesThrough?: Record<string, string[]>;
  agent: AspectAgentRules;
  /** The aspect's CSS whatever its tokens, for Tailwind's `addBase`: chains, paint, defaults. */
  css: (context: AspectCssContext) => CssRules;
  /**
   * The CSS of one word of its part, applied to `[data-<key>~="<token>"]` at
   * rest or under the token's prefix: its complete declarations, so a later
   * situation replaces an earlier one whole (`raised-2 aria-selected:raised`
   * is one step when selected). Top-level entries are declarations on the
   * element; keys starting with `&` are rules on the same element
   * (`&[data-surface]`, `&:not([data-surface])`).
   */
  rules: (value: ParsedValue, context: AspectCssContext) => CssRules;
  /**
   * Tailwind spacing utilities the aspect hooks into, by root (`p` for `p-4`).
   * The class keeps its own CSS and also gets the hook's declarations, its value
   * resolved like Tailwind's own, so the aspect can read what classes set.
   * Variants and arbitrary values apply too.
   */
  utilityHooks?: Record<string, UtilityHook>;
  /**
   * Toolbar only, in the browser: what the CSS can't see around an element, as
   * instructions for the agent. Shown in the picker and added to the element's
   * prompt. Called for any picked element: return nothing when it doesn't apply.
   */
  inspect?: (element: Element) => string[];
}

/** The declarations a hooked class also gets, from its value on the spacing scale (`p-4` → `--spacing(4)`, which Tailwind resolves to `calc(var(--spacing) * 4)`). */
export type UtilityHook = (value: string) => Record<string, string>;

export interface Aspect extends AspectDefinition {
  /** `data-<key>` */
  attribute: string;
  settings: AspectSetting[];
  colorFields: AspectColorField[];
  rangeFields: AspectRangeField[];
  lightFields: AspectLightField[];
  variables: Record<string, string>;
  strictTheme: string[];
  eases: string[];
  keepsAround: string[];
  easesThrough: Record<string, string[]>;
  suffixes: AspectValue[];
  suffixGroups: SuffixGroup[];
  utilityHooks: Record<string, UtilityHook>;
}

/** Intent changes on one element, by aspect key: the attribute's whole new value, prefixed tokens included. `null` removes the attribute. */
export type AspectChanges = Record<string, string | null>;
