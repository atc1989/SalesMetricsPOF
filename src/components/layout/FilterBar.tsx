import { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// The one filter row: fields bottom-aligned so labels line up and controls share the 36px height.
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card className={cn("flex-row flex-wrap items-end gap-3 p-4", className)}>
      {children}
    </Card>
  );
}

// Label above control, sentence case, 13px muted. Use for every filter and form control in a FilterBar.
export function FilterField({
  label,
  htmlFor,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-44 flex-1 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}
