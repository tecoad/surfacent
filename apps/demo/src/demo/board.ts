import { announce, createChange, definePrimitive, elements, nearestInDirection, prepareAnnouncements, type ChangeDetails } from "@ui-sdk/core";
import { shortcuts } from "@ui-sdk/core/shortcuts";
import { createParts } from "@ui-sdk/react/primitive";

type BoardReason = "item-press" | "list-navigation";

type BoardOptions = {
  /** The card zoomed in on, by its value, or null for the whole board. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null, details: ChangeDetails<BoardReason>) => void;
};

type Card = { value: string; label: string };

/**
 * What a click uses inside a card instead of opening it: native controls and
 * the roles of ui-sdk's, whose popups render inside the card too.
 */
const CONTROLS = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  '[contenteditable]:not([contenteditable="false"])',
  ...["button", "link", "checkbox", "radio", "switch", "tab", "option", "menuitem", "menuitemcheckbox", "menuitemradio", "slider", "spinbutton", "combobox", "textbox", "searchbox", "listbox", "menu"].map(
    (role) => `[role="${role}"]`,
  ),
].join(", ");

/** Each arrow as a direction on screen, [x, y]. */
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The board's cards, between them: each is a tab stop, the arrows go to the
 * nearest card that way on screen (Home and End to the first and last), and
 * Enter or a click zooms in on one: a click anywhere on it but on a control,
 * which keeps the click. Zoomed in, the open card is what's accessible: it's
 * the only stop, and what the zoom dims is inert, out of the tab order and the
 * screen reader's way (a click on it still zooms there).
 * The keys inside the open card are its own: the arrows zoom on to the next
 * card from the card itself (Shift+Tab gets back to it), or with nothing
 * focused. Zooming in and out is announced; moving between cards is said by
 * where focus lands.
 */
const board = definePrimitive({
  name: "board",
  options: { value: "value", defaultValue: "value", onValueChange: "callback" },
  controlled: ["value"],
  state: (options: BoardOptions) => ({ value: options.value ?? options.defaultValue ?? null }),
  sync: (options) => (options.value === undefined ? {} : { value: options.value }),
  api: (context) => {
    const change = createChange(context);
    return {
      open: (value: string, event: Event) => change("value", value, { reason: "item-press", event }),
      label: (value: string) => context.props<Card>("card", value)?.label ?? value,
      /** Moves focus from a card to the nearest one that way, or the first or last, and zoomed in, the zoom with it. */
      move(from: string, to: readonly [number, number] | "first" | "last", event: KeyboardEvent) {
        const cards = elements<Card>(context, "card");
        const origin = cards.find((card) => card.key === from);
        if (!origin) return false;
        const others = cards.filter((card) => card !== origin).map((card) => ({ key: card.key, rect: card.el.getBoundingClientRect() }));
        const key = to === "first" ? cards[0].key : to === "last" ? cards[cards.length - 1].key : nearestInDirection(origin.el.getBoundingClientRect(), others, to);
        const target = cards.find((card) => card.key === key);
        if (!target || target === origin) return false;
        const zoomed = context.store.get().value !== null;
        if (zoomed) change("value", target.key, { reason: "list-navigation", event });
        // Zoomed in, the camera brings the card into view: the page mustn't scroll.
        target.el.focus({ preventScroll: zoomed });
        return true;
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      bind: (el, part) => {
        const doc = el.ownerDocument;
        prepareAnnouncements(doc);
        let shown = part.store.get().value;
        const stop = part.store.subscribe(() => {
          const { value } = part.store.get();
          if (value === shown) return;
          if (value === null) announce("Zoomed out to the board.", { doc });
          else if (shown === null) announce(`Zoomed in on ${part.api.label(value)}.`, { doc });
          shown = value;
        });
        // Zoomed in with nothing focused, as when the page opens on a card,
        // the arrows go on from the open card.
        const arrows = Object.entries(ARROWS).map(([key, direction]) =>
          shortcuts.register(
            key.toLowerCase(),
            (event) => {
              const { value } = part.store.get();
              if (value !== null) part.api.move(value, direction, event);
            },
            {
              when: () => part.store.get().value !== null && (!doc.activeElement || doc.activeElement === doc.body),
            },
          ),
        );
        return () => {
          stop();
          arrows.forEach((off) => off());
        };
      },
    }),
    card: slot<Card, { open: boolean }>({
      props: { value: "string", label: "string" },
      role: "group",
      state: (state, { key }) => ({ open: state.value === key }),
      attrs: (state, part) => ({
        tabindex: state.value === null || state.value === part.key ? "0" : "-1",
        "aria-label": part.props.label,
        "aria-roledescription": "card",
        "aria-describedby": `${part.id}-hint`,
        "data-open": state.value === part.key ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, key, api, store }) => {
          const press = event as KeyboardEvent;
          if (press.target !== el || press.altKey || press.ctrlKey || press.metaKey) return;
          if (press.key === "Enter") {
            if (store.get().value === key) return;
            press.preventDefault();
            api.open(key, press);
            return;
          }
          const to = ARROWS[press.key] ?? (press.key === "Home" ? "first" : press.key === "End" ? "last" : undefined);
          if (to && api.move(key, to, press)) press.preventDefault();
        },
        click: (event, { el, key, api, store }) => {
          const control = (event.target as Element).closest(CONTROLS);
          if (control && control !== el && el?.contains(control)) return;
          if (store.get().value !== key) api.open(key, event);
        },
      },
    }),
    // The card's own value, from the card it's in.
    content: slot<{ value?: string }>({
      props: { value: { kind: "string", from: "card" } },
      attrs: (state, part) => ({ inert: state.value !== null && state.value !== part.props.value ? "" : undefined }),
    }),
    // What the cards' keys are, for the screen reader to describe each card with.
    hint: slot({
      attrs: (_state, part) => ({ id: `${part.id}-hint`, hidden: "" }),
    }),
  }),
});

export const {
  Root: BoardRoot,
  Card: BoardCard,
  Content: BoardContent,
  Hint: BoardHint,
} = createParts(board, { root: "div", card: "div", content: "div", hint: "p" });
