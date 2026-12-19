/**
 * Deterministic simulated provider payloads for strict test mode and Preview.
 * Never used as a silent fallback for live merchant generations outside those modes.
 */

import { deflateSync } from "node:zlib";

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** Valid PNG larger than the 100-byte provider sanity check. */
export function simulatedPngBytes(): Buffer {
  const width = 64;
  const height = 64;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const i = row + 1 + x * 3;
      raw[i] = (x * 3 + y) % 256;
      raw[i + 1] = (x + y * 5) % 256;
      raw[i + 2] = (x * 7 + y * 11) % 256;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function promptFromBody(body: BodyInit | null | undefined): string {
  if (typeof body !== "string" || !body.trim()) return "";
  try {
    const parsed = JSON.parse(body) as {
      input?: unknown;
      messages?: Array<{ content?: unknown }>;
      prompt?: unknown;
    };
    if (typeof parsed.input === "string") return parsed.input;
    if (typeof parsed.prompt === "string") return parsed.prompt;
    const parts = (parsed.messages ?? [])
      .map((item) => (typeof item.content === "string" ? item.content : ""))
      .filter(Boolean);
    return parts.join("\n");
  } catch {
    return body;
  }
}

function quotedBlock(prompt: string, label: string): string {
  const match = prompt.match(new RegExp(`${label}:\\s*"""([\\s\\S]*?)"""`, "i"));
  return match?.[1]?.trim() ?? "";
}

function avisJson(): string {
  return JSON.stringify({
    analysis: {
      sentiment: "mitige",
      positives: ["Accueil mentionné"],
      negatives: ["Attente mentionnée"],
      issue: "Délai",
      mainTopic: "Service",
      urgency: "faible",
      recommendations: ["Répondre sans inventer de geste commercial"],
      sensitive: false,
      sensitiveReasons: [],
      humanReviewRequired: false,
    },
    responses: [
      { id: "professionnelle", label: "Réponse professionnelle", text: "Merci pour votre avis. Nous prenons en compte votre retour." },
      { id: "chaleureuse", label: "Réponse chaleureuse", text: "Merci d'avoir pris le temps de nous écrire. Votre message compte pour nous." },
      { id: "courte", label: "Réponse courte et efficace", text: "Merci pour votre retour." },
    ],
  });
}

function calendarJson(): string {
  const posts = Array.from({ length: 30 }, (_, i) => ({
    objective: "Visibilité locale",
    contentType: "Conseil",
    network: "Instagram",
    subject: `Publication simulée jour ${i + 1}`,
    hook: "Une idée de contenu locale",
    body: `Texte simulé de test pour le jour ${i + 1}, sans offre inventée.`,
    hashtags: "#commerce #local",
    suggestedTime: "10:00",
    visualIdea: "Photo du commerce",
    cta: "Passez nous voir",
  }));
  return JSON.stringify({ posts });
}

function simulatedTextFromPrompt(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes("tu améliores une réponse") || lower.includes('{"improved"')) {
    const draft = quotedBlock(prompt, "Réponse actuelle") || "Proposition simulée de test, sans appel fournisseur.";
    return JSON.stringify({
      improved: draft,
      notes: "Réponse simulée Preview, aucun fournisseur IA n'a été appelé.",
    });
  }
  if (lower.includes("analyser un avis") || (lower.includes("professionnelle") && lower.includes("chaleureuse") && lower.includes("courte"))) {
    return avisJson();
  }
  if (lower.includes("calendrier éditorial") || lower.includes("exactement 30") || lower.includes("dayindex")) {
    return calendarJson();
  }
  return "Simulation Preview — texte d'interface, aucun fournisseur IA n'a été appelé.";
}

function simulatedChatContent(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes("texte à améliorer")) {
    const original = quotedBlock(prompt, "Texte à améliorer") || "Texte d'affiche simulé.";
    return JSON.stringify({
      improved: original,
      slogans: ["Commerce local"],
      notes: "Réponse simulée Preview.",
    });
  }
  if (lower.includes("adcopy") || lower.includes("affiche") || lower.includes("plv") || lower.includes("brief")) {
    if (lower.includes("propose") || lower.includes("brief") || lower.includes("suggestion")) {
      return JSON.stringify({
        title: "Affiche simulée",
        slogan: "Votre commerce de proximité",
        hook: "Découvrez la sélection du moment",
        adCopy: "Passez nous voir en magasin.",
        description: "Visuel simulé de test",
        style: "Commercial",
        primaryColor: "#0f172a",
        secondaryColor: "#38bdf8",
        mood: "clair",
        composition: "center",
      });
    }
  }
  if (lower.includes("améliore ce texte")) {
    const original = quotedBlock(prompt, "Texte") || "Publication simulée.";
    return JSON.stringify({
      improved: original,
      hashtags: "#commerce #local",
      notes: "Réponse simulée Preview.",
    });
  }
  if (lower.includes("hashtags")) {
    return JSON.stringify({ hashtags: "#commerce #local #boutique", notes: "Réponse simulée Preview." });
  }
  if (lower.includes("idées de posts") || lower.includes("idees de posts")) {
    return JSON.stringify({
      ideas: [
        { subject: "Produit du jour", contentType: "Produit", network: "Instagram", hook: "À découvrir en magasin" },
        { subject: "Conseil local", contentType: "Conseil", network: "Facebook", hook: "Une idée simple" },
      ],
    });
  }
  if (lower.includes("planning marketing")) {
    return JSON.stringify({
      advice: ["Varier les formats de publication."],
      emptyDays: [],
      similarPairs: [],
    });
  }
  return JSON.stringify({
    notes: "Assistance simulée de test.",
    ideas: ["Idée locale 1", "Idée locale 2"],
    hashtags: ["#commerce", "#local"],
  });
}

export function simulatedOpenAiHttp(url: string, init?: RequestInit): Response {
  const path = new URL(url).pathname;
  const prompt = promptFromBody(init?.body ?? null);

  if (path === "/v1/images/generations") {
    return Response.json({
      data: [{ b64_json: simulatedPngBytes().toString("base64") }],
    });
  }

  if (path === "/v1/chat/completions") {
    return Response.json({
      choices: [{ message: { content: simulatedChatContent(prompt) } }],
    });
  }

  if (path === "/v1/responses") {
    return Response.json({
      output_text: simulatedTextFromPrompt(prompt),
    });
  }

  if (path === "/v1/videos" && (init?.method ?? "GET").toUpperCase() === "POST") {
    return Response.json({ id: "vid_simulated_test", status: "failed" });
  }

  if (path.startsWith("/v1/videos/") && path.endsWith("/content")) {
    return new Response(Buffer.alloc(0), { status: 404 });
  }

  if (path.startsWith("/v1/videos/")) {
    return Response.json({ id: path.slice("/v1/videos/".length), status: "failed" });
  }

  return Response.json({ error: { message: "simulated_unknown_path" } }, { status: 404 });
}
