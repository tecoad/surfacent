import { getAspect, parseWord } from "surfacent-core";
import { describe, expect, it } from "vitest";
import { COMPONENT_KINDS, kindOf, offersIn, prefixFor, STATES, stateOfPrefix } from "./states";

/** An element from markup. */
function element(html: string): Element {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host.firstElementChild!;
}

const state = (key: string) => STATES.find((entry) => entry.key === key)!;

describe("the kind of an element", () => {
  it("is the first kind it matches, an element at last", () => {
    expect(kindOf(element('<input type="email">')).key).toBe("field");
    expect(kindOf(element("<textarea></textarea>")).key).toBe("field");
    expect(kindOf(element('<input type="checkbox">')).key).toBe("toggle");
    expect(kindOf(element('<button role="switch" data-unchecked=""></button>')).key).toBe("toggle");
    expect(kindOf(element('<div role="tab" aria-selected="false"></div>')).key).toBe("option");
    expect(kindOf(element('<button aria-haspopup="menu"></button>')).key).toBe("menu-button");
    expect(kindOf(element('<a href="/">Home</a>')).key).toBe("link");
    expect(kindOf(element("<button>Save</button>")).key).toBe("button");
    expect(kindOf(element("<div></div>")).key).toBe("element");
    expect(kindOf(null).key).toBe("element");
  });

  it("offers states that exist, each starting with words its aspects have", () => {
    for (const kind of COMPONENT_KINDS) {
      for (const [key, start] of Object.entries(kind.states)) {
        expect(STATES.some((entry) => entry.key === key), `${kind.key}: ${key}`).toBe(true);
        for (const [aspectKey, word] of Object.entries(start ?? {})) {
          const aspect = getAspect(aspectKey);
          expect(aspect, `${kind.key} ${key}: ${aspectKey}`).toBeTruthy();
          expect("value" in parseWord(aspect!, word), `${kind.key} ${key}: ${aspectKey} "${word}"`).toBe(true);
        }
      }
    }
  });

  it("starts hover and focus rising and press sinking, as the movement chips did", () => {
    for (const kind of COMPONENT_KINDS) {
      if (kind.states.hover) expect(kind.states.hover).toEqual({ surface: "up" });
      if (kind.states.focus) expect(kind.states.focus).toEqual({ surface: "up" });
      if (kind.states.press) expect(kind.states.press).toEqual({ surface: "down" });
    }
  });
});

describe("a state's kind", () => {
  it("is an interaction for a moment's reaction, a condition for what the element is a while", () => {
    const interactions = STATES.filter((entry) => entry.kind === "interaction").map((entry) => entry.key);
    expect(interactions).toEqual(["hover", "focus", "focus-within", "press"]);
    expect(STATES.every((entry) => entry.kind === "interaction" || entry.kind === "condition")).toBe(true);
  });

  it("offers a color and a material only in conditions, a surface and a text's ink in every state, density and corners in none", () => {
    const offered = (key: string) => ["surface", "color", "material", "text", "density", "corner"].filter((aspect) => offersIn(getAspect(aspect)!, state(key)));
    expect(offered("hover")).toEqual(["surface", "text"]);
    expect(offered("press")).toEqual(["surface", "text"]);
    expect(offered("invalid")).toEqual(["surface", "color", "material", "text"]);
    expect(offered("selected")).toEqual(["surface", "color", "material", "text"]);
  });

  it("starts each interaction with a move", () => {
    for (const kind of COMPONENT_KINDS) {
      for (const [key, start] of Object.entries(kind.states)) {
        if (state(key).kind !== "interaction") continue;
        for (const [aspectKey, word] of Object.entries(start ?? {})) {
          const read = parseWord(getAspect(aspectKey)!, word);
          expect("value" in read && read.value.part, `${kind.key} ${key}: ${aspectKey} "${word}"`).toBe("move");
        }
      }
    }
  });
});

describe("a state's prefix", () => {
  it("reads any way source writes it, and only one prefix alone", () => {
    expect(stateOfPrefix("aria-checked")?.key).toBe("checked");
    expect(stateOfPrefix("data-[state=open]")?.key).toBe("open");
    expect(stateOfPrefix("focus-visible")?.key).toBe("focus");
    expect(stateOfPrefix("active")?.key).toBe("press");
    expect(stateOfPrefix("md:hover")).toBeNull();
    expect(stateOfPrefix("md")).toBeNull();
  });

  it("is written the way the element's library marks it, or as its attributes already write it", () => {
    expect(prefixFor(state("checked"), element('<button role="switch" data-unchecked=""></button>'), [])).toBe("data-checked");
    expect(prefixFor(state("checked"), element('<button role="switch" data-state="unchecked"></button>'), [])).toBe("data-[state=checked]");
    expect(prefixFor(state("checked"), element('<input type="checkbox">'), [])).toBe("checked");
    expect(prefixFor(state("checked"), element('<div role="checkbox" aria-checked="false"></div>'), [])).toBe("aria-checked");
    expect(prefixFor(state("checked"), element('<input type="checkbox">'), ["aria-checked"])).toBe("aria-checked");
    expect(prefixFor(state("disabled"), element("<button></button>"), [])).toBe("disabled");
    expect(prefixFor(state("disabled"), element('<div role="option"></div>'), [])).toBe("aria-disabled");
    expect(prefixFor(state("hover"), null, [])).toBe("hover");
  });
});
