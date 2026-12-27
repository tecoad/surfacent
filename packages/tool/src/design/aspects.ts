// The toolbar talks to aspects only through surfacent-core's registry, so
// new aspects (corners, spacing…) show up in the picker, the settings panel and
// the prompts without UI changes.

import {
  aspects,
  namedVariable,
  settings,
  withNamed,
  type Aspect,
  type AspectChanges,
  type RegisteredColorField,
  type RegisteredLightField,
  type RegisteredRangeField,
  type RegisteredSetting,
} from "surfacent-core";
import { isLive } from "./live";

export {
  agentGuide,
  aspects,
  colorFields,
  lightFields,
  rangeFields,
  cssValue,
  defaultOf,
  DIMMER,
  GROUND,
  LIGHT_FILL_L,
  settingVar,
  STRICT,
  strictTheme,
  describeChanges,
  getSetting,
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

/** The aspects as the page has them, for the names it had when they were last read. */
let page: { names: string; aspects: readonly Aspect[]; settings: readonly AspectSetting[] } | undefined;

/** The toolbar's own style elements, which name nothing: a preview's CSS, and what suspends transitions. */
const OWN_STYLE = "style[data-surfacent-css], style[data-surfacent-live]";
const isOwn = (node: Node) => (node instanceof Element ? node : node.parentElement)?.matches(OWN_STYLE) ?? false;

/** Whether a change in the page's head can change what its CSS says. */
const changesPage = ({ type, target, addedNodes, removedNodes }: MutationRecord) =>
  !isOwn(target) && (type !== "childList" || [...addedNodes, ...removedNodes].some((node) => !isOwn(node)));

let head: MutationObserver | undefined;
/** The page's CSS changed since its names were read. */
let stale = true;

/** Whether the page's CSS changed since the last time it was asked, watched from the first. */
function pageChanged(): boolean {
  if (!head) {
    head = new MutationObserver((records) => {
      stale ||= records.some(changesPage);
    });
    head.observe(document.head, { childList: true, characterData: true, attributes: true, subtree: true });
    // A linked stylesheet says nothing until it loads.
    document.addEventListener("load", (event) => (stale ||= event.target instanceof HTMLLinkElement), true);
  }
  const changed = stale || head.takeRecords().some(changesPage);
  stale = false;
  return changed;
}

/**
 * The aspects and their settings as the page has them, with the values its
 * `@plugin` block names (a material, by its settings), which the plugin lists
 * on :root. The same ones while those names stay. They're read again only once
 * the page's CSS changed, and never while a setting moves: reading a computed
 * style right after a preview wrote to the page restyles all of it at once.
 */
function readPage() {
  if (page && (isLive() || !pageChanged())) return page;
  const style = getComputedStyle(document.documentElement);
  const names = aspects.map((aspect) => (aspect.named === undefined ? "" : style.getPropertyValue(namedVariable(aspect)).trim()));
  const key = names.join();
  if (page?.names !== key) {
    const own = aspects.map((aspect, index) => withNamed(aspect, names[index]!.split(/\s+/)));
    page = { names: key, aspects: own, settings: own.flatMap((aspect) => aspect.settings.map((setting) => ({ ...setting, aspect: aspect.key }))) };
  }
  return page;
}

/** The registry's aspects, with the values the page's `@plugin` block names: what its attributes take. */
export const pageAspects = () => readPage().aspects;
/** The settings the page's `@plugin` block has: the registry's, and those of the values it names. */
export const pageSettings = () => readPage().settings;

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

/** Settings grouped for display, in the order they come: the registry's, unless given others. */
export function settingGroups(list: readonly AspectSetting[] = settings): Array<{ group: string; settings: AspectSetting[] }> {
  const groups = new Map<string, AspectSetting[]>();
  for (const setting of list) {
    const own = groups.get(setting.group) ?? [];
    own.push(setting);
    groups.set(setting.group, own);
  }
  return [...groups].map(([group, own]) => ({ group, settings: own }));
}
