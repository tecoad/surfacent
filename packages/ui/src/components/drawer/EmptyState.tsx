import type { ReactNode } from "react"

/**
 * What a drawer's part says while it has nothing to show: an icon, a title
 * and a line on how to fill it, centered in the room the part has.
 */
export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 text-center [&>svg]:size-5 [&>svg]:text-chrome-faint">
      {icon}
      <span className="text-ag-sm font-medium text-chrome-soft">{title}</span>
      {children && <span className="text-ag-xs text-chrome-muted">{children}</span>}
    </div>
  )
}
