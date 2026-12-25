import { Surfacent, type SurfacentProps } from "surfacent-tool";

/**
 * The toolbar on the demo's pages. It finds surfacent's MCP server through the
 * Vite plugin and connects once it runs. How to start it: settings → MCP. A
 * page can drive its drawer (`open`, onOpenChange), open it without picking
 * (pickOnOpen) and know where it opens (onPlacementChange).
 */
export function DemoToolbar({ appName, ...host }: { appName: string } & Pick<SurfacentProps, "open" | "onOpenChange" | "pickOnOpen" | "onPlacementChange">) {
  return <Surfacent appName={appName} onCopy={(prompt) => console.debug("[surfacent] copied prompt\n\n" + prompt)} {...host} />;
}
