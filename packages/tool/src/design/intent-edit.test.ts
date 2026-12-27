import { getAspect } from "surfacent-core";
import { describe, expect, it } from "vitest";
import {
  changeFor,
  keptTokens,
  liftIn,
  liftWord,
  moveIn,
  restValue,
  situationTokens,
  suffixIn,
  switchedOff,
  valueIn,
  withBase,
  withLift,
  withMove,
  withSituationOf,
  withSituationWord,
  withSuffix,
} from "./intent-edit";
import { inStates } from "./states";

const surface = getAspect("surface")!;
const color = getAspect("color")!;
const corner = getAspect("corner")!;
const density = getAspect("density")!;
const material = getAspect("material")!;
const text = getAspect("text")!;

const steps = surface.suffixGroups.find((group) => group.label === "Steps")!;
const tint = color.suffixGroups.find((group) => group.label === "Tint")!;
const ink = text.suffixGroups.find((group) => group.label === "Ink")!;

describe("picking the value at rest", () => {
  it("keeps every prefixed token where it was", () => {
    expect(withBase(surface, "flat md:sunken", "flat md:sunken", "raised")).toBe("raised md:sunken");
    expect(withBase(surface, "md:sunken hover:up", null, "raised")).toBe("raised md:sunken hover:up");
    expect(withBase(corner, "0 md:1", null, "pill")).toBe("pill md:1");
  });

  it("keeps the suffix where it still goes with the new value", () => {
    expect(withBase(surface, "raised-2 hover:up", null, "sunken")).toBe("sunken-2 hover:up");
    expect(withBase(surface, "raised-2", null, "flat")).toBe("flat");
    expect(withBase(color, "red-tint", null, "blue")).toBe("blue-tint");
    expect(withBase(color, "red-tint", null, "neutral")).toBe("neutral");
    expect(withBase(text, "caption-muted", null, "heading")).toBe("heading-muted");
  });

  it("Not set leaves the prefixed tokens, an ink that stands alone, or nothing", () => {
    expect(withBase(surface, "flat md:sunken", null, null)).toBe("md:sunken");
    expect(withBase(surface, "raised", null, null)).toBeNull();
    expect(withBase(text, "caption-muted aria-selected:caption", null, null)).toBe("muted aria-selected:caption");
  });

  it("writes the default only where the source does", () => {
    expect(withBase(density, "tight lg:loose", "tight lg:loose", "same")).toBe("lg:loose");
    expect(withBase(density, "tight", "same", "same")).toBe("same");
    expect(withBase(material, "glass md:solid", null, "solid")).toBe("md:solid");
    // On a sheet of glass a surface without the attribute isn't solid, so picking it writes it.
    expect(withBase(material, "glass", null, "solid", "", null)).toBe("solid");
  });

  it("turning the switch off goes back to the source's own value, or the aspect's", () => {
    expect(switchedOff(corner, "concentric md:0", "2 md:0")).toBe("2 md:0");
    expect(switchedOff(corner, "concentric", "concentric")).toBe("1");
    expect(switchedOff(corner, "concentric", null)).toBe("1");
  });

  it("reads what the element is at rest, with only prefixed tokens too", () => {
    expect(restValue(surface, "raised-2 hover:up")).toBe("raised");
    expect(restValue(corner, "md:1")).toBe("concentric");
    expect(restValue(surface, "hover:up")).toBeNull();
    expect(restValue(corner, null)).toBeNull();
  });
});

describe("suffixes", () => {
  it("step a position, keeping the rest of the attribute", () => {
    expect(withSuffix(surface, "raised md:sunken", steps, "2")).toBe("raised-2 md:sunken");
    expect(suffixIn(surface, "raised-2 md:sunken", steps)).toBe("2");
    expect(withSuffix(surface, "raised-2", steps, null)).toBe("raised");
  });

  it("take one of a group at most", () => {
    expect(withSuffix(text, "caption", ink, "muted")).toBe("caption-muted");
    expect(withSuffix(text, "caption-faint", ink, "muted")).toBe("caption-muted");
    expect(withSuffix(color, "red", tint, "tint")).toBe("red-tint");
    expect(suffixIn(color, "red-tint", tint)).toBe("tint");
  });

  it("stand alone where the aspect lets them (a text's ink)", () => {
    expect(withSuffix(text, null, ink, "faint")).toBe("faint");
    expect(withSuffix(text, "muted md:body", ink, null)).toBe("md:body");
  });

  it("clearing one that isn't there changes nothing", () => {
    expect(withSuffix(surface, "raised md:sunken", steps, null)).toBe("raised md:sunken");
  });
});

describe("a state", () => {
  it("reads and picks its value, its suffix and its move, every other token as written", () => {
    expect(valueIn(surface, "sunken hover:raised-2 md:flat", "hover")).toEqual({ base: "raised", suffix: "2" });
    expect(withBase(surface, "sunken hover:up", "sunken", "raised", "hover")).toBe("sunken hover:up hover:raised");
    expect(withBase(surface, "sunken hover:raised-2 md:flat", "sunken", "flat", "hover")).toBe("sunken md:flat hover:flat");
    expect(withBase(surface, "sunken hover:raised", "sunken", null, "hover")).toBe("sunken");
    expect(withSuffix(surface, "sunken aria-selected:raised", steps, "2", "aria-selected")).toBe("sunken aria-selected:raised-2");
    expect(suffixIn(surface, "sunken aria-selected:raised-2", steps, "aria-selected")).toBe("2");
  });

  it("writes a text's ink alone, the role it has around it kept", () => {
    expect(withSuffix(text, "caption", ink, "muted", "disabled")).toBe("caption disabled:muted");
    expect(withSuffix(text, "caption disabled:muted", ink, "faint", "disabled")).toBe("caption disabled:faint");
  });

  it("takes one move, which keeps its distance and share when it turns", () => {
    expect(withMove(surface, "raised", "hover", "up")).toBe("raised hover:up");
    expect(withMove(surface, "raised hover:up-2/50", "hover", "down")).toBe("raised hover:down-2/50");
    expect(moveIn(surface, "raised hover:down-2/50", "hover")).toEqual({ part: "move", base: "down", suffix: "2", share: 50 });
    expect(withMove(surface, "raised hover:up group-hover:up", "hover", null)).toBe("raised group-hover:up");
  });

  it("reads its move as shares of a level, + toward the viewer and − away, 60 without /", () => {
    expect(liftIn(surface, "raised", "hover")).toBeNull();
    expect(liftIn(surface, "raised hover:up", "hover")).toBe(60);
    expect(liftIn(surface, "raised active:down", "active")).toBe(-60);
    expect(liftIn(surface, "raised hover:up/40", "hover")).toBe(40);
    expect(liftIn(surface, "raised hover:up-2/50", "hover")).toBe(100);
    expect(liftIn(surface, "raised hover:down-3", "hover")).toBe(-180);
  });

  it("writes a lift as one level's share, without it where it's every move's, and no move for null", () => {
    expect(liftWord(surface, 60)).toBe("up");
    expect(liftWord(surface, -60)).toBe("down");
    expect(liftWord(surface, -30)).toBe("down/30");
    expect(liftWord(surface, 140)).toBe("up/100");
    expect(withLift(surface, "raised hover:up-2 md:flat", "hover", 40)).toBe("raised md:flat hover:up/40");
    expect(withLift(surface, "raised hover:up hover:raised", "hover", null)).toBe("raised hover:raised");
    expect(liftWord(color, 40)).toBeNull();
  });

  it("writes 0 as a move of no share, so a press holds it where it rests over a hover's rise", () => {
    expect(withLift(surface, "raised hover:up/50 active:down", "active", 0)).toBe("raised hover:up/50 active:down/0");
    expect(liftIn(surface, "raised hover:up/50 active:down/0", "active")).toBe(0);
    expect(Object.is(liftIn(surface, "raised active:down/0", "active"), 0)).toBe(true);
    expect(withLift(surface, "raised", "hover", 0)).toBe("raised hover:up/0");
    expect(withLift(surface, "raised hover:up/50", "active", 0, "down")).toBe("raised hover:up/50 active:down/0");
  });

  it("starts with a word in the part it is", () => {
    expect(withSituationWord(surface, "sunken", "focus", "up")).toBe("sunken focus:up");
    expect(withSituationWord(surface, "sunken focus:down", "focus", "up")).toBe("sunken focus:up");
    expect(withSituationWord(color, null, "aria-invalid", "red")).toBe("aria-invalid:red");
    expect(withSituationWord(color, "accent", "aria-invalid", "nope")).toBe("accent");
  });

  it("is its prefixes in any order, and goes back to the source's or away whole", () => {
    expect(situationTokens(surface, "raised md:hover:up hover:md:flat hover:up", "hover:md").map((token) => token.raw)).toEqual(["md:hover:up", "hover:md:flat"]);
    expect(withSituationOf(surface, "raised hover:flat hover:up md:sunken", "hover", null)).toBe("raised md:sunken");
    expect(withSituationOf(surface, "raised hover:flat", "hover", "flat hover:up-2")).toBe("raised hover:up-2");
  });
});

describe("tokens no control edits", () => {
  it("are every prefixed one but the states' own", () => {
    const shown = (aspect: typeof surface) => (token: Parameters<typeof inStates>[1]) => inStates(aspect, token);
    expect(keptTokens(surface, "raised md:sunken hover:up active:down hover:up-2 aria-selected:raised md:hover:up", shown(surface))).toEqual(["md:sunken", "md:hover:up"]);
    // A text's role in a state is no state's to edit: only its ink is.
    expect(keptTokens(text, "caption-muted aria-selected:caption aria-selected:caption hover:muted", shown(text))).toEqual(["aria-selected:caption"]);
    // A density and corners edit no state: they stay as written, under their aspect.
    expect(keptTokens(density, "tight hover:loose", shown(density))).toEqual(["hover:loose"]);
    expect(keptTokens(corner, "0 data-checked:1.25", shown(corner))).toEqual(["data-checked:1.25"]);
    expect(keptTokens(color, null, shown(color))).toEqual([]);
  });
});

describe("what's a change", () => {
  it("the source's value again isn't, in any order", () => {
    expect(changeFor("hover:up raised", "raised  hover:up")).toBeUndefined();
    expect(changeFor(null, null)).toBeUndefined();
  });

  it("anything else is the attribute's whole new value, or null to remove it", () => {
    expect(changeFor("raised md:sunken", "flat md:sunken")).toBe("raised md:sunken");
    expect(changeFor(null, "raised")).toBeNull();
  });
});
