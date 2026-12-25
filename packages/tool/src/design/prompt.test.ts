import { afterEach, describe, expect, it } from "vitest";
import type { Annotation } from "../types";
import { composeComment, fromServerAnnotation, serverFields, settingsPrompt, toServerAnnotation } from "./prompt";

const base: Annotation = {
  id: "1",
  x: 0,
  y: 0,
  element: "div.card",
  elementPath: "main > div.card",
  timestamp: 1,
  comment: "make it stand out",
};

describe("what the server keeps", () => {
  it("sends the composed instruction as the comment, the person's words as the note, and the intents as data", () => {
    const annotation = { ...base, aspects: { surface: "raised" } };
    const fields = serverFields(annotation);
    expect(fields.comment).toBe(composeComment(annotation));
    expect(fields.comment).toMatch(/data-surface="raised"/);
    expect(fields.comment).toMatch(/Note: make it stand out$/);
    expect(fields.note).toBe("make it stand out");
    expect(fields.intents).toEqual({ surface: "raised" });
    expect(fields.notes).toEqual([]);
    expect(fields.intent).toBe("change");
  });

  it("clears the intents on the server when a note has none any more", () => {
    expect(serverFields({ ...base, aspects: undefined })).toEqual({
      comment: "make it stand out",
      note: "make it stand out",
      intents: null,
      notes: null,
      aspects: null,
    });
  });

  it("never sends local bookkeeping", () => {
    expect("_syncedTo" in toServerAnnotation({ ...base, _syncedTo: "ses_1" })).toBe(false);
  });
});

describe("reading a server's annotation back", () => {
  it("restores the person's note, so the next instruction doesn't nest the previous one", () => {
    const annotation = { ...base, aspects: { surface: "raised" } };
    const roundTrip = fromServerAnnotation(toServerAnnotation(annotation));
    expect(roundTrip.comment).toBe("make it stand out");
    expect(composeComment(roundTrip)).toBe(composeComment(annotation));
  });

  it("recovers the note from an older server's composed comment", () => {
    const legacy = { ...base, aspects: { surface: "raised" }, comment: 'Set data-surface="raised" on this element.\nNote: make it stand out' };
    expect(fromServerAnnotation(legacy).comment).toBe("make it stand out");
    expect(fromServerAnnotation({ ...legacy, comment: 'Set data-surface="raised" on this element.' }).comment).toBe("");
  });

  it("keeps plain notes as they are and drops cleared intents", () => {
    const plain = fromServerAnnotation({ ...base, aspects: null, intents: null });
    expect(plain.comment).toBe("make it stand out");
    expect(plain.aspects).toBeUndefined();
  });
});

describe("what only the page shows", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("goes with the change, as a line and as data", () => {
    document.body.innerHTML = `<aside class="bg-gray-900" style="background-color: rgb(17, 24, 39)"><div id="card"></div></aside>`;
    const annotation = { ...base, comment: "", selector: "#card", aspects: { surface: "raised hover:up" } };
    const [instruction, note, ...more] = composeComment(annotation).split("\n");
    expect(instruction).toBe('Set data-surface="raised hover:up".');
    expect(note).toMatch(/^It sits in <aside class="bg-gray-900">, which paints a background of its own/);
    expect(more).toEqual([]);
    expect(serverFields(annotation).notes).toEqual([note]);
  });
});

describe("transition classes on an element the change converts", () => {
  /** The instruction for `aspects` on an element with `cssClasses`. */
  const instruction = (aspects: Record<string, string | null>, cssClasses: string) =>
    composeComment({ ...base, comment: "", aspects, cssClasses }).split("\n");

  it("go when they ease only what the attributes paint, with the classes that only time them", () => {
    expect(instruction({ surface: "raised hover:up" }, "bg-white transition duration-300 ease-out delay-75 hover:bg-gray-50")).toEqual([
      'Set data-surface="raised hover:up" and remove `bg-white` `transition` `duration-300` `ease-out` `delay-75` `hover:bg-gray-50`.',
    ]);
    expect(instruction({ color: "neutral hover:accent" }, "transition-all md:transition-colors duration-150")).toEqual([
      'Set data-color="neutral hover:accent" and remove `transition-all` `md:transition-colors` `duration-150`.',
    ]);
    expect(instruction({ surface: "raised hover:up" }, "transition-shadow shadow-sm hover:shadow-md")).toEqual([
      'Set data-surface="raised hover:up" and remove `transition-shadow` `shadow-sm` `hover:shadow-md`.',
    ]);
  });

  it("transition-transform stays for a transform the element animates, with the timing it uses, and the instruction says the attribute's changes don't ease while it's there", () => {
    // An icon that turns on the group's hover and changes color.
    expect(instruction({ color: "neutral group-hover:accent" }, "transition-transform duration-200 group-hover:rotate-90 transition-colors")).toEqual([
      'Set data-color="neutral group-hover:accent" and remove `transition-colors`.',
      "`transition-transform` stays, but while it's there, the changes data-color makes don't ease.",
    ]);
    // A fade the code drives (it toggles opacity-0): the class is the only sign of it.
    expect(instruction({ surface: "raised", text: "caption" }, "transition-opacity transition-colors ease-in")).toEqual([
      'Set data-surface="raised" and remove `transition-colors`.',
      'Set data-text="caption".',
      "`transition-opacity` stays, but while it's there, the changes data-surface and data-text make don't ease.",
    ]);
  });

  it("transition-transform goes with the only transform it eased, when the change removes it (a press's scale, which a move replaces)", () => {
    expect(instruction({ surface: "raised hover:up active:down" }, "transition-transform active:scale-95 duration-150 transition-colors")).toEqual([
      'Set data-surface="raised hover:up active:down" and remove `transition-transform` `active:scale-95` `duration-150` `transition-colors`.',
    ]);
  });

  it("an arbitrary transition goes when it eases only what the attributes paint; otherwise it stays and is named, as none at all does", () => {
    expect(instruction({ surface: "flat hover:up" }, "transition-[background-color,color] duration-300")).toEqual([
      'Set data-surface="flat hover:up" and remove `transition-[background-color,color]` `duration-300`.',
    ]);
    expect(instruction({ surface: "flat hover:up" }, "transition-[width] duration-300 bg-white")).toEqual([
      'Set data-surface="flat hover:up" and remove `bg-white`.',
      "`transition-[width]` stays, but while it's there, the changes data-surface makes don't ease.",
    ]);
    expect(instruction({ color: "neutral hover:accent" }, "transition-[color,transform] transition-(--fade)")).toEqual([
      'Set data-color="neutral hover:accent".',
      "`transition-[color,transform]` and `transition-(--fade)` stay, but while they're there, the changes data-color makes don't ease.",
    ]);
    // Nothing that stays eases: the timing classes go.
    expect(instruction({ surface: "flat hover:up" }, "transition-none duration-300")).toEqual([
      'Set data-surface="flat hover:up" and remove `duration-300`.',
      "`transition-none` stays, but while it's there, the changes data-surface makes don't ease.",
    ]);
  });

  it("a transition of paint the change doesn't take over stays with the classes that paint it, and is named", () => {
    // data-corner alone paints the radius: the colors stay the classes', and so does their easing.
    expect(instruction({ corner: "1" }, "rounded-lg hover:bg-gray-50 transition-colors duration-200")).toEqual([
      'Set data-corner="1" and remove `rounded-lg`.',
      "`transition-colors` stays, but while it's there, the changes data-corner makes don't ease.",
    ]);
    // A text role paints the ink, not a shadow; `transition` eases everything, so it goes.
    expect(instruction({ text: "caption" }, "transition-shadow hover:shadow-md")).toEqual([
      'Set data-text="caption".',
      "`transition-shadow` stays, but while it's there, the changes data-text makes don't ease.",
    ]);
    expect(instruction({ corner: "1" }, "transition hover:bg-gray-50")).toEqual(['Set data-corner="1" and remove `transition`.']);
  });

  it("leaves what applies under reduced motion alone: nothing eases there anyway", () => {
    expect(instruction({ surface: "raised hover:up" }, "transition-colors motion-reduce:transition-none motion-reduce:duration-0")).toEqual([
      'Set data-surface="raised hover:up" and remove `transition-colors`.',
    ]);
  });

  it("leaves them all where no attribute the change sets eases (density), or the change only removes one", () => {
    expect(instruction({ density: "tight" }, "transition-all transition-transform duration-300")).toEqual(['Set data-density="tight".']);
    expect(instruction({ surface: null }, "transition-transform duration-300")).toEqual(["Remove data-surface."]);
  });
});

describe("saving settings through an agent", () => {
  it("lists the settings of the registry, and nothing that isn't one (the moves' old shares, the response's)", () => {
    const prompt = settingsPrompt({ "surface-step": 0.04, "surface-motion": 2, "surface-up": 50, "response-rise": 3 });
    expect(prompt).toContain("\n  surface-step: 0.04;\n  surface-motion: 2;");
    expect(prompt).not.toContain("surface-up");
    expect(prompt).not.toContain("response-rise");
  });
});
