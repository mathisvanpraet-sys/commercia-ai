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
  // Root layout title template already appends "· Commercia AI".
  return { title: tool ? tool.menu : "Outil" };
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
