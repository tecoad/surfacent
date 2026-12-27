// What a surface draws along its edge, and what a sheet of glass does to the
// colors behind it. Apart from the aspects, so what draws a sheet in the
// browser (packages/material) shares it without bringing them along.

/** The inks a surface starts from: dark on a light fill, light on a dark one. */
export const INK_ON_LIGHT_L = 0.21;
export const INK_ON_DARK_L = 0.96;

/** How strong a surface's line is: a hairline of its ink. */
export const LINE_ALPHA = 0.11;

/** surface-highlight's default: how strong the light on an edge is. */
export const HIGHLIGHT = 0.6;

/** How much more vivid what shows through a sheet is: a blur evens its colors out, and the neutral fill over it grays them. */
export const VIVID = 0.6;

/**
 * `color` at `amount` (0 to 1) of its strength. A relative color, not
 * color-mix(): Tailwind writes every color-mix() with a variable twice, a
 * fallback for browsers without it and the mix under @supports.
 */
export const fade = (color: string, amount: string) => `oklch(from ${color} l c h / calc(alpha * ${amount}))`;

/** Shadows as one box-shadow, the first on top. */
export const layers = (list: readonly string[]) => list.join(", ");

/** An offset of `length` away from the light, as a shadow's x and y: straight down with the light above. */
export const away = (length: string) => `calc(var(--_surface-away-x) * ${length}) calc(var(--_surface-away-y) * ${length})`;

/** The light on the edge facing it, which grows with elevation, over the edge line it overlaps. */
export const RIM = `inset ${away("1px")} 0 0 var(--_surface-rim)`;
/** The edge line, inside the box. */
export const LINE = `inset 0 0 0 1px ${fade("var(--_surface-edge)", "var(--_surface-line)")}`;
/** The far lip of a recess, across from the light. */
export const LIP = `inset ${away("-1px")} 0 0 var(--_surface-lip)`;

/**
 * The line of a sheet's layer and of a surface on one: black or white, the
 * side its ink is on. What eases reads the sheet's own numbers there from
 * outside it, and one that changed on every frame, as its ink's line does,
 * would start its easing again each time.
 */
export const SHEET_EDGE = `oklch(calc(${INK_ON_DARK_L} - ${INK_ON_DARK_L - INK_ON_LIGHT_L} * var(--_surface-light)) 0 0 / ${LINE_ALPHA})`;
