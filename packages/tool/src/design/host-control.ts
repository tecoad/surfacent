// The page around the toolbar can drive its drawer: open it or close it
// (`open`, with onOpenChange hearing the toolbar's own ways to open and close
// it), choose whether opening it starts picking an element (`pickOnOpen`), and
// know where it opens (onPlacementChange), to make room for it or keep clear
// of it.

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

/** Where the drawer opens: the side its button is on, and whether it docks beside the page, which makes room for it, or floats over it. */
export type DrawerPlacement = { side: "left" | "right"; docked: boolean };

/**
 * Whether the toolbar is open: its own state, or, given `open`, the host's,
 * which the toolbar's button, Esc, its × and its shortcut ask to change
 * through onOpenChange. The setter keeps its identity, so a callback the
 * toolbar made once still reaches the latest props.
 */
export function useOpenState(open: boolean | undefined, onOpenChange: ((open: boolean) => void) | undefined): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [own, setOwn] = useState(false);
  const active = open ?? own;
  const latest = useRef({ open, onOpenChange, active });
  latest.current = { open, onOpenChange, active };
  const setActive = useCallback<Dispatch<SetStateAction<boolean>>>((next) => {
    const { open, onOpenChange, active } = latest.current;
    const value = typeof next === "function" ? next(active) : next;
    if (value === active) return;
    if (open === undefined) setOwn(value);
    onOpenChange?.(value);
  }, []);
  return [active, setActive];
}

/** Tells the host where the drawer opens, on mount and whenever that changes. */
export function useReportPlacement({ side, docked }: DrawerPlacement, onPlacementChange: ((placement: DrawerPlacement) => void) | undefined) {
  useEffect(() => {
    onPlacementChange?.({ side, docked });
  }, [side, docked]);
}

/**
 * Whether a click on the page picks an element: from the moment the drawer
 * opens, with `pickOnOpen`, until it closes, and in between as its pick button
 * and P turn it on and off. The page is left alone otherwise. Closed, the
 * drawer never picks.
 */
export function usePicking(open: boolean, pickOnOpen: boolean): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [picking, setPicking] = useState(open && pickOnOpen);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setPicking(open && pickOnOpen);
  }
  return [open && picking, setPicking];
}
