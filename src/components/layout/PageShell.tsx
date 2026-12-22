import { ReactNode } from "react";

import { TextReveal } from "@/components/arc/text-reveal/text-reveal";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  headerCenter?: ReactNode;
  actions?: ReactNode;
};

// The one page header: no frame (the sections below draw their own), title reveals once on mount.
export function PageHeader({ title, subtitle, headerCenter, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <TextReveal key={title} as="h1" text={title} className="text-2xl font-medium tracking-tight" />
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {headerCenter ? <div className="flex items-center">{headerCenter}</div> : null}
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function PageShell({ children, ...header }: PageHeaderProps & { children: ReactNode }) {
  return (
    <section className="space-y-6">
      <PageHeader {...header} />
      {children}
    </section>
  );
}
