import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { StudioWorkspace } from "@/components/studio/studio-workspace";
import { getStudio, type StudioId } from "@/lib/studios";

const STUDIO_IDS: StudioId[] = ["design", "plv", "video", "social", "campaigns", "calendar"];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ studio: string }>;
}): Promise<Metadata> {
  const { studio } = await params;
  const definition = getStudio(studio);
  return { title: definition?.title ?? "Studio" };
}

export default async function StudioPage({
  params,
}: {
  params: Promise<{ studio: string }>;
}) {
  const { studio } = await params;
  if (!STUDIO_IDS.includes(studio as StudioId)) notFound();
  return (
    <AppShell>
      <Suspense fallback={<p className="text-sm text-muted">Chargement du studio…</p>}>
        <StudioWorkspace studioId={studio as StudioId} />
      </Suspense>
    </AppShell>
  );
}
