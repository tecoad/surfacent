import type { ReactElement } from "react";

export type CardSpec = {
  id: string;
  label: string;
  /** Drawn from a print of the app, or proposed from apps/us to cover more primitives. */
  origin: "print" | "proposal";
  /** The columns it takes, where there are that many. */
  span: 1 | 2;
  /** It shows more of its content when it's given more room than its own height: a column can end in it. */
  grows?: boolean;
  element: ReactElement;
};
