import type { Ref } from "react";
import { Lab, type Sample } from "./Lab";

const SAMPLES: Sample[] = [
  {
    name: "Button · raised",
    code: 'data-surface="raised hover:up focus-visible:up active:down"',
    render: (ref, held) => (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        data-surface="raised hover:up focus-visible:up active:down"
        data-corner="concentric"
        data-held={held}
        className="h-(--density-control) px-4 font-medium"
      >
        Deploy
      </button>
    ),
  },
  {
    name: "Ghost button · no position",
    code: 'data-surface="hover:up focus-visible:up active:down"',
    render: (ref, held) => (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        data-surface="hover:up focus-visible:up active:down"
        data-corner="concentric"
        data-held={held}
        className="h-(--density-control) px-4 font-medium"
      >
        Share
      </button>
    ),
  },
  {
    name: "Chip · flat",
    code: 'data-surface="flat hover:up active:down"',
    render: (ref, held) => (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        data-surface="flat hover:up active:down"
        data-corner="pill"
        data-held={held}
        data-text="caption"
        className="h-(--density-control) px-3 font-medium"
      >
        Filter
      </button>
    ),
  },
  {
    name: "List row · no position",
    code: 'data-surface="hover:up active:down"',
    render: (ref, held) => (
      <div data-surface="flat" data-corner="concentric" className="grid w-48 gap-0.5 p-1">
        <button
          ref={ref as Ref<HTMLButtonElement>}
          data-surface="hover:up active:down"
          data-corner="concentric"
          data-held={held}
          className="flex h-(--density-control) items-center px-2 text-left"
        >
          Inbox
        </button>
        <button data-surface="hover:up active:down" data-corner="concentric" className="flex h-(--density-control) items-center px-2 text-left">
          Drafts
        </button>
      </div>
    ),
  },
  {
    name: "Input · sunken",
    code: 'data-surface="sunken focus:up"',
    render: (ref, held) => (
      <input
        ref={ref as Ref<HTMLInputElement>}
        data-surface="sunken focus:up"
        data-corner="concentric"
        data-held={held}
        placeholder="Search…"
        className="h-(--density-control) w-48 px-3 outline-none"
      />
    ),
  },
  {
    name: "Card · raised",
    code: 'data-surface="raised hover:up"',
    render: (ref, held) => (
      <div
        ref={ref as Ref<HTMLDivElement>}
        role="button"
        tabIndex={0}
        data-surface="raised hover:up"
        data-corner="concentric"
        data-held={held}
        className="grid w-48 gap-0.5 p-3 text-left"
      >
        <span className="font-medium">Card</span>
        <span data-text="caption-muted">Open project</span>
      </div>
    ),
  },
];

/**
 * Prototype for moves: an element that imitates the physical world answers
 * hover, focus and press only by changing level. Elements that don't move in
 * the held state stay at rest.
 */
export function StatesLab() {
  return (
    <Lab
      title="States lab"
      description="One law for everything: attention brings an element closer, a press pushes it in. Hold a state to see every element in it, or pick Off and use the mouse."
      samples={SAMPLES}
    />
  );
}
