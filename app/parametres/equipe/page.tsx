"use client";

import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { TeamWorkspace } from "@/components/org/team-workspace";

export default function TeamPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-sm text-muted">Chargement…</p>}>
        <TeamWorkspace />
      </Suspense>
    </AppShell>
  );
}
