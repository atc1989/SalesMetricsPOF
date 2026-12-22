"use client";

import Link from "next/link";
import { ArrowRight, CalendarPlus, ListChecks, UserPlus, type LucideIcon } from "lucide-react";

import { PageShell } from "@/components/layout/PageShell";
import type { FormType } from "@/services/formPrintTracking.service";
import { FORM_META, RecentPrintsTable } from "./RecentPrintsTable";

const entries: { type: FormType; icon: LucideIcon; description: string }[] = [
  { type: "ER", icon: CalendarPlus, description: "Book a venue, equipment and people for an event." },
  { type: "SC", icon: ListChecks, description: "Track the 17 steps of an event with a guest speaker." },
  { type: "PI", icon: UserPlus, description: "List the guests each leader invites and when to follow up." },
];

export function EventFormsHome() {
  return (
    <PageShell title="Event forms" subtitle="Fill in, save and print event documents.">
      <div className="grid gap-4 md:grid-cols-3">
        {entries.map(({ type, icon: Icon, description }) => (
          <Link
            key={type}
            href={FORM_META[type].path}
            className="group flex flex-col gap-3 rounded-(--radius-panel) border bg-card p-5 shadow-(--shadow-resting) transition-colors hover:border-(--border-strong) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--foreground)"
          >
            <span className="grid size-10 place-items-center rounded-(--radius-control) bg-muted text-muted-foreground">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="space-y-1">
              <span className="block text-base font-medium">{FORM_META[type].name}</span>
              <span className="block text-sm text-muted-foreground">{description}</span>
            </span>
            <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium">
              Open form
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </span>
          </Link>
        ))}
      </div>

      <RecentPrintsTable max={12} />
    </PageShell>
  );
}
