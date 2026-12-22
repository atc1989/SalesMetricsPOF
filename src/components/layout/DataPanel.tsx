import { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type DataPanelProps = {
  /** A string, or a node such as Arc InViewTitle for an animated heading. */
  title?: ReactNode;
  description?: string;
  /** Buttons on the right of the title row (export, add). */
  actions?: ReactNode;
  /** Filters or search under the title row. */
  toolbar?: ReactNode;
  /** Totals row or pagination under the content. */
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
};

// The one container for tables and lists: a tight title row, then the content flush to the edges.
// No empty band above the table: title, actions and any status text share the first row.
export function DataPanel({ title, description, actions, toolbar, footer, className, children }: DataPanelProps) {
  const hasHead = title || description || actions;
  return (
    <Card className={cn("gap-0 overflow-hidden py-0", className)}>
      {hasHead ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
          <div className="min-w-0">
            {typeof title === "string" ? <h2 className="text-base font-medium">{title}</h2> : title}
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {toolbar ? <div className="border-b px-5 py-3">{toolbar}</div> : null}
      <div className="min-w-0">{children}</div>
      {footer ? <div className="border-t px-5 py-3">{footer}</div> : null}
    </Card>
  );
}
