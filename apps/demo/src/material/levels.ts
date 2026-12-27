/** The positions a surface can take, the lowest first, and what each is in words. The attribute is whole, so its moves get their CSS. */
export const LEVELS = [
  { name: "sunken-2", where: "Two levels in", surface: "sunken-2 hover:up active:down" },
  { name: "sunken", where: "One level in", surface: "sunken hover:up active:down" },
  { name: "flat", where: "On the page", surface: "flat hover:up active:down" },
  { name: "raised", where: "One level up", surface: "raised hover:up active:down" },
  { name: "raised-2", where: "Two levels up", surface: "raised-2 hover:up active:down" },
  { name: "raised-3", where: "Three levels up", surface: "raised-3 hover:up active:down" },
] as const;

/** Surfacent's own materials, and the ones this app names (index.css). */
export const MATERIALS = [
  { value: "solid", label: "Solid", does: "Stops the light" },
  { value: "glass", label: "Glass", does: "Lets some through, soft" },
  { value: "liquid", label: "Liquid", does: "Lets more through, bent" },
  { value: "ice", label: "Ice", does: "Lets the most through, sharp" },
] as const;

export type MaterialName = (typeof MATERIALS)[number]["value"];

/** What can be behind them. */
export const BACKDROPS = [
  { value: "chart", label: "Chart" },
  { value: "knit", label: "Knit" },
  { value: "text", label: "Text" },
] as const;

export type BackdropName = (typeof BACKDROPS)[number]["value"];
