import type { Ref } from "react";
import { Lab, type Sample } from "./Lab";

/** Each color as its pigment and its dye, written whole. */
const COLORS = [
  { label: "Accent", solid: "accent", tint: "accent-tint" },
  { label: "Red", solid: "red", tint: "red-tint" },
  { label: "Orange", solid: "orange", tint: "orange-tint" },
  { label: "Yellow", solid: "yellow", tint: "yellow-tint" },
  { label: "Green", solid: "green", tint: "green-tint" },
  { label: "Teal", solid: "teal", tint: "teal-tint" },
  { label: "Blue", solid: "blue", tint: "blue-tint" },
  { label: "Purple", solid: "purple", tint: "purple-tint" },
  { label: "Pink", solid: "pink", tint: "pink-tint" },
];

/** Every color side by side, as a flat surface (solid or tint) or as ink; the row's readout follows the accent. */
function Palette({ target, kind }: { target: Ref<HTMLElement>; kind: "solid" | "tint" | "ink" }) {
  return (
    <div className="flex max-w-72 flex-wrap justify-center gap-1.5">
      {COLORS.map(({ label, solid, tint }) => {
        const ref = solid === "accent" ? (target as Ref<HTMLSpanElement>) : undefined;
        if (kind === "ink") {
          return (
            <span key={label} ref={ref} data-color={solid} data-text="caption" className="font-medium">
              {label}
            </span>
          );
        }
        const color = kind === "tint" ? tint : solid;
        return (
          <span key={label} ref={ref} data-surface="flat" data-color={color} data-corner="concentric" data-text="caption" className="px-1.5 py-0.5 font-medium">
            {label}
          </span>
        );
      })}
    </div>
  );
}

const SAMPLES: Sample[] = [
  {
    name: "Palette · solid",
    code: 'data-surface="flat" data-color="red", and each color',
    render: (ref) => <Palette target={ref} kind="solid" />,
  },
  {
    name: "Palette · tint",
    code: 'data-surface="flat" data-color="red-tint", and each color',
    render: (ref) => <Palette target={ref} kind="tint" />,
  },
  {
    name: "Palette · ink",
    code: 'data-color="red", and each color, no surface',
    render: (ref) => <Palette target={ref} kind="ink" />,
  },
  {
    name: "Button",
    code: 'data-surface="raised hover:up focus-visible:up active:down" data-color="accent"',
    render: (ref) => (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        data-surface="raised hover:up focus-visible:up active:down"
        data-color="accent"
        data-corner="concentric"
        className="h-(--density-control) px-4 font-medium"
      >
        Deploy
      </button>
    ),
  },
  {
    name: "Badge",
    code: 'data-surface="flat" data-color="accent"',
    render: (ref) => (
      <span
        ref={ref as Ref<HTMLSpanElement>}
        data-surface="flat"
        data-color="accent"
        data-corner="pill"
        data-text="caption"
        className="px-2.5 py-0.5 font-medium"
      >
        New
      </span>
    ),
  },
  {
    name: "Soft button · tint",
    code: 'data-surface="raised hover:up focus-visible:up active:down" data-color="accent-tint"',
    render: (ref) => (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        data-surface="raised hover:up focus-visible:up active:down"
        data-color="accent-tint"
        data-corner="concentric"
        className="h-(--density-control) px-4 font-medium"
      >
        Invite
      </button>
    ),
  },
  {
    name: "Callout · tint",
    code: 'data-surface="flat" data-color="accent-tint", a solid button inside',
    render: (ref) => (
      <div ref={ref as Ref<HTMLDivElement>} data-surface="flat" data-color="accent-tint" data-corner="concentric" className="grid w-64 gap-1 p-3">
        <span className="font-medium">Heads up</span>
        <span data-text="caption">Builds move to the new runtime on Monday.</span>
        <button
          data-surface="raised hover:up active:down"
          data-color="accent"
          data-corner="concentric"
          data-text="caption"
          data-density="tight"
          className="mt-1 h-(--density-control) justify-self-start px-2.5 font-medium"
        >
          Review
        </button>
      </div>
    ),
  },
  {
    name: "Switch, on",
    code: 'track: sunken, accent · knob: raised, data-color="neutral"',
    render: (ref) => (
      <span ref={ref as Ref<HTMLSpanElement>} data-surface="sunken" data-color="accent" data-corner="pill" className="relative block h-6 w-10">
        <span data-surface="raised" data-color="neutral" data-corner="pill" className="absolute top-0.5 left-[18px] size-5" />
      </span>
    ),
  },
  {
    name: "Count in a button",
    code: 'count: data-surface="sunken", no color: takes the color below',
    render: (ref) => (
      <button
        data-surface="raised hover:up active:down"
        data-color="accent"
        data-corner="concentric"
        className="inline-flex h-(--density-control) items-center gap-2 pr-1.5 pl-3.5 font-medium"
      >
        Inbox
        <span ref={ref as Ref<HTMLSpanElement>} data-surface="sunken" data-corner="concentric" data-text="caption" className="px-1.5 py-0.5 tabular-nums">
          12
        </span>
      </button>
    ),
  },
  {
    name: "Field",
    code: 'data-surface="sunken focus:up", no color',
    render: (ref) => (
      <input
        ref={ref as Ref<HTMLInputElement>}
        data-surface="sunken focus:up"
        data-corner="concentric"
        placeholder="Search…"
        className="h-(--density-control) w-48 px-3 outline-none"
      />
    ),
  },
  {
    name: "Neutral card",
    code: 'data-surface="raised" data-color="neutral"',
    render: (ref) => (
      <div ref={ref as Ref<HTMLDivElement>} data-surface="raised" data-color="neutral" data-corner="concentric" className="grid w-48 gap-0.5 p-3">
        <span className="font-medium">Card</span>
        <span data-text="caption-muted">Neutral on any color</span>
      </div>
    ),
  },
  {
    name: "Link · no surface",
    code: 'data-color="accent"',
    render: (ref) => (
      <a
        ref={ref as Ref<HTMLAnchorElement>}
        href="#"
        onClick={(event) => event.preventDefault()}
        data-color="accent"
        className="font-medium underline-offset-2 hover:underline"
      >
        View invoices
      </a>
    ),
  },
  {
    name: "Ghost button · no position",
    code: 'data-surface="hover:up active:down" data-color="accent"',
    render: (ref) => (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        data-surface="hover:up active:down"
        data-color="accent"
        data-corner="concentric"
        className="h-(--density-control) px-4 font-medium"
      >
        Learn more
      </button>
    ),
  },
];

/**
 * Prototype for colored materials: the accent and the hue colors share one
 * chroma, tone and step scale. No controls: change what a row sits on, its
 * color or its state with the toolbar.
 */
export function ColorLab() {
  return (
    <Lab
      title="Color lab"
      description="The accent and the hue colors share the accent's chroma, tone and step scale: exactly their color on the page plane, lighter per level up and darker per level down by Step scale. Solid is the pigment; tint is a neutral surface leaning toward the color, with text in the color."
      samples={SAMPLES}
      controls={false}
    />
  );
}
