// The design settings as the page has them: CSS variables on <html>, which
// the design panels override live and the dev server saves to the @plugin block.

import { settingFromCss, settings, settingVar, STRICT } from "./aspects";

export type Values = Record<string, number>;
export type Status = "idle" | "saving" | "saved" | "copied" | "error";

/** Where the dev server reads and writes the @plugin block: GET says which file, POST merges options into it. */
export const ENDPOINT = "/__surfacent/settings";

export const root = () => document.documentElement;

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
  for (const setting of settings) {
    values[setting.key] = settingFromCss(setting, style.getPropertyValue(settingVar(setting.key)).trim()) ?? setting.default;
  }
  return values;
}

/** What the stylesheet says, without the panel's live overrides. */
export function readPersisted(): Values {
  const overrides = settings.map((setting) => [setting.key, root().style.getPropertyValue(settingVar(setting.key))] as const);
  for (const [key] of overrides) root().style.removeProperty(settingVar(key));
  const values = readVars();
  for (const [key, value] of overrides) if (value) root().style.setProperty(settingVar(key), value);
  return values;
}

export function clearOverrides(keys: readonly string[] = settings.map((setting) => setting.key)) {
  for (const key of keys) root().style.removeProperty(settingVar(key));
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
