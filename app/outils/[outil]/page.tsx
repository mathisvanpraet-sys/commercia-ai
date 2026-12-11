import type { Metadata } from "next";
import { Suspense } from "react";
import { ToolScreen } from "@/components/tool-workspace";
import { getTool } from "@/lib/catalog";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ outil: string }>;
}): Promise<Metadata> {
  const { outil } = await params;
  const tool = getTool(outil);
  return { title: tool ? `${tool.menu} · Commercia AI` : "Outil · Commercia AI" };
}

export default function OutilPage({
  params,
}: {
  params: Promise<{ outil: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <OutilContent params={params} />
    </Suspense>
  );
}

async function OutilContent({
  params,
}: {
  params: Promise<{ outil: string }>;
}) {
  const { outil } = await params;
  return <ToolScreen slug={outil} />;
}
