import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

export type Surface = "raised" | "flat" | "sunken" | "ground";

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/** Keyboard focus only; the outline takes the accent by itself. */
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * One size. Density scales it: the region it sits in, or data-density on the
 * button itself to make one stand out (loose) or recede (tight) in its context.
 * Attention brings it closer, a press pushes it in; the ghost has no fill
 * until it moves.
 */
export function Button({
  variant = "raised",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: "raised" | "flat" | "ghost" | "primary" }) {
  const base = cx(
    "inline-flex h-(--density-control) shrink-0 items-center justify-center gap-1.5 px-3.5 font-medium whitespace-nowrap select-none disabled:opacity-50",
    focusRing,
  );
  if (variant === "primary") {
    return (
      <button
        data-surface="raised hover:up active:down"
        data-color="accent"
        data-corner="concentric"
        className={cx(base, className)}
        {...props}
      />
    );
  }
  if (variant === "ghost") {
    return (
      <button
        data-surface="hover:up active:down"
        data-corner="concentric"
        data-text="muted hover:body"
        className={cx(base, className)}
        {...props}
      />
    );
  }
  return <button data-surface={`${variant} hover:up active:down`} data-corner="concentric" className={cx(base, className)} {...props} />;
}

export function Card({ surface = "flat", className, ...props }: ComponentProps<"div"> & { surface?: Surface }) {
  return <div data-surface={surface} data-corner="1" className={className} {...props} />;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-surface="sunken focus:up"
      data-corner="concentric"
      className={cx("h-(--density-control) w-full px-3", focusRing, className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-surface="sunken focus:up"
      data-corner="concentric"
      className={cx("w-full resize-none px-3 py-2", focusRing, className)}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select
      data-surface="sunken focus:up"
      data-corner="concentric"
      className={cx("h-(--density-control) w-full px-2.5", focusRing, className)}
      {...props}
    >
      {children}
    </select>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span data-text="caption-faint">{hint}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      data-surface="sunken"
      // On, the track is the accent.
      data-color="aria-checked:accent"
      data-corner="pill"
      className={cx("relative h-5 w-9 shrink-0 transition-colors", focusRing)}
    >
      <span
        data-surface="raised"
        data-corner="concentric"
        data-color="neutral"
        className={cx("absolute top-0.5 left-0.5 size-4 transition-transform", checked && "translate-x-4")}
      />
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div data-surface="sunken" data-corner="concentric" role="tablist" aria-label={label} className="inline-flex h-(--density-control) gap-1 p-1">
      {options.map((option) => (
        <button
          key={option}
          role="tab"
          aria-selected={option === value}
          onClick={() => onChange(option)}
          // The selected tab is raised, in full ink; every tab still moves.
          data-surface="hover:up active:down aria-selected:raised"
          data-corner="concentric"
          data-text="caption-muted hover:caption aria-selected:caption"
          className={cx("h-full min-w-11 px-2.5 font-medium", focusRing)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

// Fill, ink and edge come from data-color: statuses are hue colors as a tint,
// the accent badge is solid. The neutral badge has no color: a wash sunk into
// what it sits on, in muted ink.
const badges = {
  success: { surface: "flat", color: "green-tint", text: "caption" },
  warning: { surface: "flat", color: "yellow-tint", text: "caption" },
  danger: { surface: "flat", color: "red-tint", text: "caption" },
  info: { surface: "flat", color: "blue-tint", text: "caption" },
  accent: { surface: "flat", color: "accent", text: "caption" },
  neutral: { surface: "sunken", color: undefined, text: "caption-muted" },
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof badges; children: ReactNode }) {
  const badge = badges[tone];
  return (
    <span
      data-surface={badge.surface}
      data-color={badge.color}
      data-text={badge.text}
      data-corner="concentric"
      className="inline-flex items-center gap-1 px-1.5 py-0.5 font-medium"
    >
      {children}
    </span>
  );
}

/** The colors an avatar can take, picked by its name. */
const AVATAR_COLORS = ["red", "orange", "amber", "lime", "green", "teal", "cyan", "blue", "indigo", "violet", "purple", "pink"];

/** One size, like every component: density scales it (data-density="tight" for a small one). */
export function Avatar({ name, className, ...props }: ComponentProps<"span"> & { name: string }) {
  const color = AVATAR_COLORS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length];
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
  return (
    <span
      data-surface="flat"
      data-color={color}
      data-corner="pill"
      data-text="caption"
      className={cx("inline-grid size-7 shrink-0 place-items-center font-semibold", className)}
      aria-hidden
      {...props}
    >
      {initials}
    </span>
  );
}

/** Live readout of the tone (OKLCH lightness) the nearest surface resolved to. */
export function ToneReadout({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [tone, setTone] = useState("");
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = () => {
      const value = Number.parseFloat(getComputedStyle(element).getPropertyValue("--_surface-l"));
      setTone(Number.isFinite(value) ? value.toFixed(3) : "");
    };
    read();
    const timer = setInterval(read, 300);
    return () => clearInterval(timer);
  }, []);
  return (
    <span ref={ref} data-text="caption-faint" className={cx("font-mono tabular-nums", className)}>
      L {tone}
    </span>
  );
}

export function SectionTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 data-text="heading">{title}</h2>
        {description && (
          <p data-text="prose-muted" className="mt-0.5">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
