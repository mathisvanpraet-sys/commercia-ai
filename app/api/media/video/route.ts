import { assertToolCallable, VIDEO_QUOTAS } from "@/lib/billing/plan-access";
import { VIDEO_INTEGRATION } from "@/lib/integrations/upcoming";
import {
  assertVideoJobOwner,
  registerVideoJobOwner,
  signVideoJobOwner,
} from "@/lib/media/video-job-owners";
import { serializeVideoContent } from "@/lib/media/video-content";
import { bindOpenAIVideoJobUser } from "@/lib/media/video-openai-provider";
import { buildVideoPrompt, resolveVideoProvider } from "@/lib/media/video-resolve";
import {
  isVideoLiveEnabled,
  isVideoProviderReady,
  parseVideoFormat,
} from "@/lib/media/video-provider";
import {
  isPrivateVideoStoragePath,
  signCreationVideoUrl,
} from "@/lib/media/video-storage";
import { accountContext } from "@/lib/server/account-source";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { gateOrgGeneration } from "@/lib/server/org-generation-gate";
import { createRequestGuard, isRequestGuardUnavailable, readIdempotencyKey } from "@/lib/server/request-guard";
import { attachRecordRpcScope } from "@/lib/server/record-generation-args";
import { callRecordRpc } from "@/lib/server/record-generation-call";
import { classifyRecordRpcError } from "@/lib/server/record-rpc-error";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Video generation API.
 * - Never invents a completed MP4 without a provider.
 * - Paid OpenAI calls require VIDEO_LIVE_ENABLED=1 (explicit owner opt-in).
 * - Quota debit happens only on successful save of a completed job (separate action).
 */

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jobId = url.searchParams.get("jobId")?.trim() ?? "";

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }

  if (!jobId) {
    const provider = resolveVideoProvider();
    const providerId = provider?.id ?? null;
    return NextResponse.json({
      ready: isVideoProviderReady(),
      liveEnabled: isVideoLiveEnabled(),
      providerId,
      isMock: providerId === "mock",
      // Authenticated only — do not expose full blockers/setup path publicly.
      readiness: {
        id: VIDEO_INTEGRATION.id,
        status: VIDEO_INTEGRATION.status,
      },
    });
  }

  const pollUserId =
    context.kind === "supabase" ? context.authUser.id : context.kind === "local" ? "local" : "";
  const ownerProof = url.searchParams.get("ownerProof")?.trim() ?? "";
  if (!pollUserId || !assertVideoJobOwner(jobId, pollUserId, ownerProof)) {
    return NextResponse.json({ error: "Job introuvable." }, { status: 404 });
  }

  const provider = resolveVideoProvider();
  if (!provider) {
    return NextResponse.json({ error: "Fournisseur vidéo non configuré." }, { status: 503 });
  }
  const job = await provider.getJob(jobId);
  if (!job) {
    return NextResponse.json({ error: "Job introuvable." }, { status: 404 });
  }
  const isMock = job.provider === "mock" || Boolean(job.videoPath?.startsWith("mock://"));
  const hasStored = isPrivateVideoStoragePath(job.videoPath);
  let previewUrl: string | null = null;
  if (hasStored && context.kind === "supabase" && job.videoPath) {
    previewUrl = await signCreationVideoUrl(context.supabase, job.videoPath, {
      ownerUserId: pollUserId,
    });
  }
  return NextResponse.json({
    job: {
      id: job.id,
      status: job.status,
      format: job.format,
      provider: job.provider,
      isMock,
      error: job.error ?? null,
      durationSeconds: job.durationSeconds ?? null,
      hasVideo: hasStored && !isMock,
      liveBilled: job.liveBilled,
      previewUrl,
      downloadable: Boolean(previewUrl),
    },
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const action = typeof body?.action === "string" ? body.action : "create";
  const tool = typeof body?.tool === "string" ? body.tool.trim() : "videos";
  const idemKey = readIdempotencyKey(request);

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous pour générer une vidéo." }, { status: 401 });
  }

  if (context.kind === "local") {
    return NextResponse.json(
      { error: "La vidéo nécessite un compte Supabase Preview." },
      { status: 400 },
    );
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }
  const account = loaded.account;
  if (!isEmailVerifiedForPaidAction(account)) {
    return NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 });
  }
  const userId = context.authUser.id;
  const guard = createRequestGuard({
    userId,
    supabase: context.supabase,
  });

  if (!account.isAdmin) {
    const gate = assertToolCallable(account.plan, tool, {
      videos: isVideoProviderReady(),
    });
    if (!gate.ok) {
      return NextResponse.json(
        {
          error:
            gate.reason === "not_operational"
              ? "La génération vidéo n'est pas disponible pour le moment."
              : "Votre offre ne permet pas cet outil vidéo.",
          readiness: VIDEO_INTEGRATION,
        },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }
  }

  const adminClient = createSupabaseAdminClient();
  const orgGate = await gateOrgGeneration({ adminClient, userId, account });
  if (!orgGate.ok) {
    return NextResponse.json({ error: orgGate.error }, { status: orgGate.status });
  }

  const provider = resolveVideoProvider();
  if (!provider) {
    return NextResponse.json(
      {
        error: "Aucun fournisseur vidéo n'est configuré. Aucune vidéo factice n'est renvoyée.",
        readiness: VIDEO_INTEGRATION,
        configHint: {
          VIDEO_PROVIDER: "openai | mock (mock interdit en Production)",
          VIDEO_LIVE_ENABLED: "1 uniquement pour autoriser un appel payant",
          VIDEO_OPENAI_API_KEY: "optionnel si OPENAI_API_KEY déjà présent",
        },
      },
      { status: 503 },
    );
  }

  if (action === "create") {
    const fields =
      body?.fields && typeof body.fields === "object"
        ? (body.fields as Record<string, string>)
        : {};
    const format = parseVideoFormat(fields.format ?? body?.format);
    const prompt = buildVideoPrompt({
      ...fields,
      description: fields.description || fields.prompt || String(body?.prompt ?? ""),
    });
    if (!format || prompt.length < 12) {
      return NextResponse.json(
        { error: "Indiquez un format (9:16, 1:1 ou 16:9) et une description d'au moins 12 caractères." },
        { status: 400 },
      );
    }

    const videoLimit = account.quotas?.videos.limit ?? VIDEO_QUOTAS[account.plan];
    const videoUsed = account.quotas?.videos.used ?? 0;
    if (!account.isAdmin && videoUsed >= videoLimit) {
      return NextResponse.json(
        { error: `Quota vidéo épuisé (${videoUsed}/${videoLimit}).` },
        { status: 403 },
      );
    }

    let rateOk = false;
    try {
      rateOk = await guard.claimRateLimit("generate:videos", 6, 60);
    } catch (error) {
      if (isRequestGuardUnavailable(error)) {
        return NextResponse.json(
          { error: "La limitation de débit persistante n'est pas disponible. Réessayez plus tard." },
          { status: 503 },
        );
      }
      throw error;
    }
    if (!rateOk) {
      return NextResponse.json(
        { error: "Trop de tentatives vidéo. Réessayez dans une minute." },
        { status: 429 },
      );
    }

    if (idemKey) {
      const begun = await guard.beginIdempotent(idemKey, "media.video.create");
      if (begun.state === "in_progress") {
        return NextResponse.json({ error: "Requête déjà en cours." }, { status: 409 });
      }
      if (begun.state === "done") {
        return NextResponse.json(begun.responseBody, { status: begun.responseStatus });
      }
    }

    const job = await provider.createJob({
      prompt,
      format,
      sector: fields.sector,
      commerceType: fields.commerceType,
      objective: fields.objective,
      tone: fields.tone,
      style: fields.style,
      product: fields.produit || fields.product,
      durationSeconds: Number(fields.durationSeconds) || 5,
    });
    registerVideoJobOwner(job.id, userId);
    if (job.provider === "openai") {
      bindOpenAIVideoJobUser(job.id, userId);
    }
    const ownerProof = signVideoJobOwner(job.id, userId);

    const isMock = job.provider === "mock";
    const payload = {
      kind: "video-job" as const,
      debited: false as const,
      ownerProof,
      job: {
        id: job.id,
        status: job.status,
        format: job.format,
        provider: job.provider,
        isMock,
        error: job.error ?? null,
        liveBilled: job.liveBilled,
      },
      notice:
        job.status === "failed"
          ? job.error
          : isMock
            ? "Mode MOCK — simulation asynchrone uniquement. Ce n'est pas une vraie vidéo. Aucun appel payant."
            : "Job créé. Aucun crédit vidéo n'est débité tant que la vidéo n'est pas terminée et sauvegardée.",
    };
    if (idemKey) await guard.completeIdempotent(idemKey, job.status === "failed" ? 422 : 200, payload);
    return NextResponse.json(payload, { status: job.status === "failed" ? 422 : 200 });
  }

  if (action === "cancel") {
    const jobId = typeof body?.jobId === "string" ? body.jobId.trim() : "";
    const ownerProof = typeof body?.ownerProof === "string" ? body.ownerProof.trim() : "";
    if (!jobId) {
      return NextResponse.json({ error: "jobId manquant." }, { status: 400 });
    }
    if (!assertVideoJobOwner(jobId, userId, ownerProof)) {
      return NextResponse.json({ error: "Job introuvable." }, { status: 404 });
    }
    const cancelled = provider.cancelJob ? await provider.cancelJob(jobId) : false;
    return NextResponse.json({
      ok: cancelled,
      debited: false,
      notice: cancelled
        ? "Job annulé. Aucun crédit vidéo débité."
        : "Annulation impossible (job déjà terminé ou non supportée).",
    });
  }

  if (action === "save") {
    // Debit only after completed job — RPC must run as authenticated user (auth.uid()).
    const jobId = typeof body?.jobId === "string" ? body.jobId.trim() : "";
    const ownerProof = typeof body?.ownerProof === "string" ? body.ownerProof.trim() : "";
    if (!jobId) {
      return NextResponse.json({ error: "jobId manquant." }, { status: 400 });
    }
    if (!assertVideoJobOwner(jobId, userId, ownerProof)) {
      return NextResponse.json({ error: "Job introuvable." }, { status: 404 });
    }
    if (provider.id === "openai") {
      bindOpenAIVideoJobUser(jobId, userId);
    }
    const job = await provider.getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: "Job introuvable." }, { status: 404 });
    }
    if (job.status === "cancelled") {
      return NextResponse.json(
        { error: "Job annulé. Aucun crédit n'a été débité.", debited: false },
        { status: 409 },
      );
    }
    if (job.status !== "completed") {
      return NextResponse.json(
        { error: "La vidéo n'est pas encore terminée. Aucun crédit n'a été débité." },
        { status: 409 },
      );
    }
    const isMock =
      job.provider === "mock" || Boolean(job.videoPath?.startsWith("mock://"));
    if (isMock) {
      return NextResponse.json(
        {
          error:
            "Job MOCK : aucune sauvegarde ni débit de crédit. Ce n'est pas une vraie vidéo.",
          debited: false,
          isMock: true,
        },
        { status: 400 },
      );
    }
    if (!isPrivateVideoStoragePath(job.videoPath)) {
      return NextResponse.json(
        {
          error:
            "Fichier vidéo non disponible en Storage privé. Aucun crédit n'a été débité.",
          debited: false,
        },
        { status: 409 },
      );
    }

    const title = (typeof body?.title === "string" ? body.title : "Vidéo IA").slice(0, 200);
    const content = serializeVideoContent({
      kind: "video",
      jobId: job.id,
      format: job.format,
      provider: job.provider,
      durationSeconds: job.durationSeconds ?? null,
      status: "completed",
      videoPath: job.videoPath!,
    });

    const rpcArgs: Record<string, unknown> = {
      p_tool: "videos",
      p_title: title,
      p_content: content,
      p_demo: false,
    };
    attachRecordRpcScope(rpcArgs, { establishmentId: null, organizationId: orgGate.organizationId });
    const { data, error } = await callRecordRpc(context.supabase, "record_video_creation", rpcArgs);
    if (error) {
      const classified = classifyRecordRpcError(
        error,
        (error.message ?? "").includes("quota")
          ? "Quota vidéo insuffisant."
          : "Enregistrement impossible. Aucun crédit débité si l'RPC a refusé.",
      );
      return NextResponse.json(
        { error: classified.kind === "quota" ? "Quota vidéo insuffisant." : classified.error, code: classified.code },
        { status: classified.kind === "quota" ? 403 : classified.status },
      );
    }

    const previewUrl = await signCreationVideoUrl(context.supabase, job.videoPath!, {
      ownerUserId: userId,
    });
    return NextResponse.json({
      ok: true,
      debited: true,
      creation: data,
      previewUrl,
      downloadable: Boolean(previewUrl),
      notice: "Vidéo sauvegardée en Storage privé. Crédit vidéo débité après succès.",
    });
  }

  return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
}
