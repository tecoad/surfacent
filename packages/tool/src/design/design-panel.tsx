// The design settings of one group of aspects, as a section of the drawer
// (one of its parts at a time): live on the page, saved back to the @plugin
// block of the app's CSS.

import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import {
  AdjustRange,
  AdjustSlider,
  cx,
  fieldRow,
  HexRow,
  LabelTip,
  labelText,
  LightPad,
  type LightValue,
  ResetButton,
  primaryButton,
  secondaryButton,
  Segmented,
  ToggleRow,
  toOklch,
} from "surfacent-ui";
import { copyTextToClipboard } from "../utils/clipboard";
import { cssValue, normalizeSetting, pageSettings, settings, settingVar, type AspectSetting, type ColorField, type LightField, type RangeField } from "./aspects";
import { panelGroups, type DesignPanelId } from "./design-panels";
import { writeLive } from "./live";
import { settingsPrompt } from "./prompt";
import { formatSetting, HUE_TRACK } from "./setting-format";
import { clearOverrides, clearOverridesAfterUpdate, ENDPOINT, readPersisted, readVars, saveOptions, type Status, type Values } from "./setting-values";

/** Served by `surfacent()` from `surfacent/vite` during development. */

/** Keys stay with the field (the toolbar's shortcuts don't fire), except Escape, which closes the panel. */
const keepKeys = (event: KeyboardEvent) => {
  if (event.key !== "Escape") event.stopPropagation();
};

/** A setting's slider: its value (and unit) in the thumb; a hue gets a rainbow field. The label is blue while unsaved. */
function SettingSlider({
  setting,
  value,
  dirty,
  onChange,
  onReset,
}: {
  setting: AspectSetting;
  value: number;
  dirty: boolean;
  /** Back to the saved value. */
  onReset: () => void;
  onChange: (value: number) => void;
}) {
  return (
    <div className={fieldRow}>
      <span data-modified={dirty || undefined} className={cx(labelText, "flex min-w-0 items-center gap-0.5")}>
        <LabelTip text={setting.label} help={setting.description} />
        {dirty && <ResetButton label={setting.label} onReset={onReset} />}
      </span>
      <div onKeyDown={keepKeys}>
        <AdjustSlider
          ariaLabel={setting.label}
          value={value}
          min={setting.min}
          max={setting.max}
          step={setting.step}
          stops={5}
          display={(next) => formatSetting(next, setting)}
          track={setting.key.endsWith("hue") ? HUE_TRACK : undefined}
          onValueChange={onChange}
        />
      </div>
    </div>
  );
}

/** A setting with named choices (surface motion): its options as segments, full width under the label. The label is blue while unsaved. */
function SettingOptions({
  setting,
  value,
  dirty,
  onChange,
  onReset,
}: {
  setting: AspectSetting;
  value: number;
  dirty: boolean;
  /** Back to the saved value. */
  onReset: () => void;
  onChange: (value: number) => void;
}) {
  const options = setting.options ?? [];
  return (
    <div className="grid gap-1.5">
      <span data-modified={dirty || undefined} className={cx(labelText, "flex min-h-6 min-w-0 items-center gap-0.5")}>
        <LabelTip text={setting.label} help={setting.description} />
        {dirty && <ResetButton label={setting.label} onReset={onReset} />}
      </span>
      <div onKeyDown={keepKeys}>
        <Segmented
          variant="track"
          label={setting.label}
          items={options.map((option, index) => ({ value: String(index), label: option.label }))}
          value={String(value)}
          onValueChange={(next) => onChange(Number(next))}
        />
      </div>
    </div>
  );
}

/** The setting a range field keeps an end in. */
const end = (field: RangeField, name: keyof RangeField["ends"]) => settings.find((setting) => setting.key === field.ends[name])!;

/** A range field (the ground): its two ends on one slider, full width under the label. The label is blue while unsaved. */
function RangeSetting({
  field,
  value,
  dirty,
  onChange,
  onReset,
}: {
  field: RangeField;
  value: [number, number];
  dirty: boolean;
  /** Back to the saved value. */
  onReset: () => void;
  onChange: (value: [number, number]) => void;
}) {
  const low = end(field, "min");
  return (
    <div className="grid gap-1.5">
      <span data-modified={dirty || undefined} className={cx(labelText, "flex min-h-6 min-w-0 items-center gap-0.5")}>
        <LabelTip text={field.label} help={field.description} />
        {dirty && <ResetButton label={field.label} onReset={onReset} />}
      </span>
      <div onKeyDown={keepKeys}>
        <AdjustRange
          ariaLabels={[low.label, end(field, "max").label]}
          value={value}
          min={low.min}
          max={low.max}
          step={low.step}
          stops={5}
          display={(next) => formatSetting(next, low)}
          onValueChange={onChange}
        />
      </div>
    </div>
  );
}

/** The setting a light field keeps a part in. */
const part = (field: LightField, name: keyof LightField["parts"]) => settings.find((setting) => setting.key === field.parts[name])!;

/**
 * A light field (the surface's light): one pad, full width under the label,
 * where the light dragged around a surface sets its direction and distance,
 * and the handle on it its strength. The label is blue while unsaved.
 */
function LightSetting({
  field,
  value,
  dirty,
  onChange,
  onReset,
}: {
  field: LightField;
  value: LightValue;
  dirty: boolean;
  /** Back to the saved value. */
  onReset: () => void;
  onChange: (value: LightValue) => void;
}) {
  const [direction, distance, strength] = (["direction", "distance", "strength"] as const).map((name) => part(field, name));
  return (
    <div className="grid gap-1.5">
      <span data-modified={dirty || undefined} className={cx(labelText, "flex min-h-6 min-w-0 items-center gap-0.5")}>
        <LabelTip text={field.label} help={field.description} />
        {dirty && <ResetButton label={field.label} onReset={onReset} />}
      </span>
      <div onKeyDown={keepKeys}>
        <LightPad
          label={field.label}
          value={value}
          max={{ distance: distance!.max, strength: strength!.max }}
          step={{ direction: direction!.step, distance: distance!.step, strength: strength!.step }}
          display={{
            direction: (next) => formatSetting(next, direction!),
            distance: (next) => formatSetting(next, distance!),
            strength: (next) => `${strength!.label} ${formatSetting(next, strength!)}`,
          }}
          onValueChange={onChange}
        />
      </div>
    </div>
  );
}

/** The setting a color field keeps a channel in. */
const channel = (field: ColorField, name: keyof ColorField["channels"]) =>
  settings.find((setting) => setting.key === field.channels[name])!;

/**
 * A color field: the settings that are its channels as one hex field, picked
 * in OKLCH (or typed as hex, OKLCH or Display P3). The label is blue while unsaved.
 */
function ColorSetting({
  field,
  color,
  dirty,
  onChange,
  onReset,
}: {
  field: ColorField;
  /** The color as CSS, from its channels. */
  color: string;
  dirty: boolean;
  /** Back to the saved value. */
  onReset: () => void;
  onChange: (css: string) => void;
}) {
  return (
    <div onKeyDown={keepKeys}>
      <HexRow
        name={field.label}
        help={field.description}
        modified={dirty}
        onReset={onReset}
        hex={color}
        space="oklch"
        opacities={false}
        onHexChange={onChange}
      />
    </div>
  );
}

/** A design panel's settings: of one of its groups (`group`, a part of its section), or all of them. */
export function DesignPanel({ panel, group }: { panel: DesignPanelId; group?: string }) {
  const groups = useMemo(() => panelGroups(panel).filter((entry) => !group || entry.group === group), [panel, group]);
  const [values, setValues] = useState<Values>(readVars);
  const [persisted, setPersisted] = useState<Values>(readPersisted);
  const [source, setSource] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    setValues(readVars());
    setPersisted(readPersisted());
  }, []);

  // Where Save writes: the app's CSS file, when the dev server knows it.
  useEffect(() => {
    let cancelled = false;
    fetch(ENDPOINT)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => !cancelled && setSource(data?.file ?? null))
      .catch(() => !cancelled && setSource(null));
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = pageSettings().filter((setting) => values[setting.key] !== persisted[setting.key]);

  const change = (setting: AspectSetting, raw: unknown) => {
    const value = normalizeSetting(setting, raw);
    writeLive(settingVar(setting.key), cssValue(setting, value));
    setValues((previous) => ({ ...previous, [setting.key]: value }));
    setStatus("idle");
  };

  /** A color picked or typed: its OKLCH channels to their settings. A grey keeps the hue there is. */
  const changeColor = (field: ColorField, css: string) => {
    const color = toOklch(css);
    if (!color) return;
    change(channel(field, "lightness"), color.l);
    change(channel(field, "chroma"), color.c);
    if (color.h !== null) change(channel(field, "hue"), color.h);
  };
  /** Back to the saved values: the live overrides go, so the stylesheet's show again. */
  const revert = (...list: AspectSetting[]) => {
    clearOverrides(list.map((setting) => setting.key));
    setValues((previous) => ({ ...previous, ...Object.fromEntries(list.map((setting) => [setting.key, persisted[setting.key]!])) }));
    setStatus("idle");
  };
  const valueOf = (setting: AspectSetting) => values[setting.key] ?? setting.default;

  const reset = () => {
    clearOverrides();
    refresh();
    setStatus("idle");
  };

  const save = async () => {
    setStatus("saving");
    try {
      // Normalized here, with the current registry.
      const options: Record<string, string> = {};
      for (const setting of pageSettings()) options[setting.key] = String(normalizeSetting(setting, values[setting.key]));
      await saveOptions(options);
      setPersisted(values);
      setStatus("saved");
      clearOverridesAfterUpdate();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus("error");
    }
  };

  const copyPrompt = async () => {
    const changed = Object.fromEntries((dirty.length ? dirty : pageSettings()).map((setting) => [setting.key, values[setting.key]]));
    await copyTextToClipboard(settingsPrompt(changed));
    setStatus("copied");
  };

  const statusText =
    status === "saving"
      ? "Saving…"
      : status === "saved"
        ? `Saved to ${source}`
        : status === "copied"
          ? "Prompt copied"
          : status === "error"
            ? error
            : source
              ? `${source}${dirty.length ? ` · ${dirty.length} unsaved` : ""}`
              : "No dev server: copy a prompt";

  return (
    <div className="flex flex-col gap-4">
      {groups.map(({ group: name, entries }) => (
        <div key={name} className="flex flex-col gap-2">
          {entries.map((entry) => {
            if ("color" in entry) {
              const { color: field } = entry;
              const channels = (["lightness", "chroma", "hue"] as const).map((name) => channel(field, name));
              return (
                <ColorSetting
                  key={field.key}
                  field={field}
                  color={`oklch(${channels.map(valueOf).join(" ")})`}
                  dirty={channels.some((setting) => valueOf(setting) !== persisted[setting.key])}
                  onChange={(css) => changeColor(field, css)}
                  onReset={() => revert(...channels)}
                />
              );
            }
            if ("range" in entry) {
              const { range: field } = entry;
              const ends = [end(field, "min"), end(field, "max")] as const;
              return (
                <RangeSetting
                  key={field.key}
                  field={field}
                  value={[valueOf(ends[0]), valueOf(ends[1])]}
                  dirty={ends.some((setting) => valueOf(setting) !== persisted[setting.key])}
                  onChange={([low, high]) => {
                    change(ends[0], low);
                    change(ends[1], high);
                  }}
                  onReset={() => revert(...ends)}
                />
              );
            }
            if ("light" in entry) {
              const { light: field } = entry;
              const parts = (["direction", "distance", "strength"] as const).map((name) => part(field, name));
              const [direction, distance, strength] = parts.map(valueOf);
              return (
                <LightSetting
                  key={field.key}
                  field={field}
                  value={{ direction: direction!, distance: distance!, strength: strength! }}
                  dirty={parts.some((setting) => valueOf(setting) !== persisted[setting.key])}
                  onChange={(next) => {
                    change(parts[0]!, next.direction);
                    change(parts[1]!, next.distance);
                    change(parts[2]!, next.strength);
                  }}
                  onReset={() => revert(...parts)}
                />
              );
            }
            const { setting } = entry;
            const value = valueOf(setting);
            const isDirty = value !== persisted[setting.key];
            if (setting.options) {
              return (
                <SettingOptions
                  key={setting.key}
                  setting={setting}
                  value={value}
                  dirty={isDirty}
                  onChange={(next) => change(setting, next)}
                  onReset={() => revert(setting)}
                />
              );
            }
            return setting.toggle ? (
              <ToggleRow
                key={setting.key}
                label={setting.label}
                help={setting.description}
                modified={isDirty}
                onReset={() => revert(setting)}
                checked={value === setting.max}
                onCheckedChange={(on) => change(setting, on ? setting.max : setting.min)}
              />
            ) : (
              <SettingSlider
                key={setting.key}
                setting={setting}
                value={value}
                dirty={isDirty}
                onChange={(next) => change(setting, next)}
                onReset={() => revert(setting)}
              />
            );
          })}
        </div>
      ))}
      {/* What's unsaved, and where it saves. */}
      <div className="border-t border-chrome-divider pt-3">
        <div className="flex items-center gap-1.5">
          <output
            title={statusText}
            className={cx(
              "min-w-0 flex-1 truncate text-ag-xs font-light",
              status === "error" ? "text-chrome-red" : status === "saved" || status === "copied" ? "text-chrome-green" : "text-chrome-muted",
            )}
          >
            {statusText}
          </output>
          <button type="button" className={secondaryButton} disabled={!dirty.length} onClick={reset}>
            Reset
          </button>
          {source ? (
            <button type="button" className={primaryButton} disabled={!dirty.length || status === "saving"} onClick={save}>
              Save
            </button>
          ) : (
            <button type="button" className={primaryButton} onClick={copyPrompt}>
              Copy prompt
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
