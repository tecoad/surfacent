import type { ReactElement } from "react";

export type CardSpec = {
  id: string;
  label: string;
  /**
   * Drawn from a print of the app, proposed to cover more primitives, or a
   * filler: a feed card the grid adds only where a row would end short.
   */
  origin: "print" | "proposal" | "filler";
  /** The columns and rows its cell takes. */
  span: 1 | 2;
  rows: 1 | 2;
  element: ReactElement;
};
