// The design settings as the page has them: CSS variables on <html>, which
// the design panels override live and the dev server saves to the @plugin block.

import { pageSettings, settingFromCss, settingVar, STRICT } from "./aspects";
import { dropLive } from "./live";

export type Values = Record<string, number>;
export type Status = "idle" | "saving" | "saved" | "copied" | "error";

/** Where the dev server reads and writes the @plugin block: GET says which file, POST merges options into it. */
export const ENDPOINT = "/__surfacent/settings";

const root = () => document.documentElement;

/** Merges `@plugin` options into the block, through the dev server. Throws with its error. */
export async function saveOptions(options: Record<string, string>): Promise<void> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ options }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? response.statusText);
}

/** Whether the stylesheet has `strict` on: the plugin writes it on :root. */
export function readStrict(): boolean {
  return getComputedStyle(root()).getPropertyValue(STRICT.variable).trim() === "1";
}

export function readVars(): Values {
  const style = getComputedStyle(root());
  const values: Values = {};
  for (const setting of pageSettings()) {
    values[setting.key] = settingFromCss(setting, style.getPropertyValue(settingVar(setting.key)).trim()) ?? setting.default;
  }
  return values;
}

/**
 * The settings the page's stylesheets declare on :root, read from their rules
 * rather than the computed style: taking the live overrides off to read under
 * them would restyle the whole page twice. Null where a stylesheet can't be
 * read (another origin's) or declares none.
 */
function declaredOnRoot(): Map<string, string> | null {
  const found = new Map<string, string>();
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if ("selectorText" in rule && "style" in rule) {
        if ((rule as CSSStyleRule).selectorText.trim() !== ":root") continue;
        const style = (rule as CSSStyleRule).style;
        for (const name of Array.from(style)) if (name.startsWith("--config-")) found.set(name, style.getPropertyValue(name).trim());
      } else if ("cssRules" in rule) {
        const condition = (rule as CSSConditionRule).conditionText;
        if (condition && "media" in rule && !matchMedia(condition).matches) continue;
        if (condition && !("media" in rule) && !CSS.supports(condition)) continue;
        visit((rule as CSSGroupingRule).cssRules);
      }
    }
  };
  try {
    for (const sheet of Array.from(document.styleSheets)) visit(sheet.cssRules);
  } catch {
    return null;
  }
  return found.size ? found : null;
}

/** What the stylesheet says, without the panel's live overrides. */
export function readPersisted(): Values {
  const declared = declaredOnRoot();
  if (declared) {
    const values: Values = {};
    for (const setting of pageSettings()) {
      values[setting.key] = settingFromCss(setting, declared.get(settingVar(setting.key)) ?? "") ?? setting.default;
    }
    return values;
  }
  const overrides = pageSettings().map((setting) => [setting.key, root().style.getPropertyValue(settingVar(setting.key))] as const);
  for (const [key] of overrides) root().style.removeProperty(settingVar(key));
  const values = readVars();
  for (const [key, value] of overrides) if (value) root().style.setProperty(settingVar(key), value);
  return values;
}

export function clearOverrides(keys: readonly string[] = pageSettings().map((setting) => setting.key)) {
  for (const key of keys) {
    dropLive(settingVar(key));
    root().style.removeProperty(settingVar(key));
  }
}

/** Drops live overrides once the saved stylesheet is in, so they never hide a later change to it. */
export function clearOverridesAfterUpdate() {
  const hot = (import.meta as unknown as { hot?: { on: Function; off?: Function } }).hot;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    hot?.off?.("vite:afterUpdate", finish);
    requestAnimationFrame(() => clearOverrides());
  };
  hot?.on("vite:afterUpdate", finish);
  setTimeout(finish, 3000);
}
