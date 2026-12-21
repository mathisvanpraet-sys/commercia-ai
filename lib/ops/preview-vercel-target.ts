/**
 * Local Vercel targeting for the isolated Preview project only.
 * Never stores or returns secrets. Fail closed on Production or any other project.
 */

export const PREVIEW_VERCEL_PROJECT = {
  projectId: "prj_bcbshbKwdGErF1XnHrQ15gVcd3JK",
  projectName: "commercia-free-opt-preview",
  orgId: "team_opv5pKakXMwlkBPeMcdEcpwJ",
} as const;

export const FORBIDDEN_VERCEL_PROJECTS = [
  {
    projectId: "prj_CgPMiKG0BVKb7vBEAthen2ZsJ8xC",
    projectName: "commercia-ai",
    reason: "production_project",
  },
  {
    projectId: "prj_D5ixjyALaN9dYrHuupQ8awFKeOLe",
    projectName: "cmai-preview-commercial-wt",
    reason: "other_preview_project",
  },
] as const;

export type VercelProjectLink = {
  projectId?: unknown;
  orgId?: unknown;
  projectName?: unknown;
};

export type PreviewVercelLinkCheck =
  | {
      ok: true;
      projectId: typeof PREVIEW_VERCEL_PROJECT.projectId;
      projectName: typeof PREVIEW_VERCEL_PROJECT.projectName;
      orgId: typeof PREVIEW_VERCEL_PROJECT.orgId;
    }
  | {
      ok: false;
      reason:
        | "missing_link"
        | "malformed_link"
        | "production_project"
        | "other_preview_project"
        | "project_mismatch";
    };

const BLOCKED_COMMANDS = new Set([
  "deploy",
  "redeploy",
  "promote",
  "rollback",
  "alias",
  "remove",
  "rm",
  "link",
  "pull",
  "login",
  "logout",
  "buy",
  "switch",
]);

const BLOCKED_ENV_SUBCOMMANDS = new Set(["add", "rm", "remove", "pull", "run"]);
const BLOCKED_GIT_SUBCOMMANDS = new Set(["connect", "disconnect"]);
const BLOCKED_HOOK_SUBCOMMANDS = new Set(["create", "delete", "rm", "remove"]);

const VALUE_FLAGS = new Set([
  "-s",
  "--scope",
  "-q",
  "--cwd",
  "--local-config",
  "-a",
  "--local-config",
  "-t",
  "--token",
  "-e",
  "--environment",
  "--git-branch",
  "-p",
  "--project",
  "--meta",
  "-n",
  "--limit",
  "--status",
]);

function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseVercelProjectLink(raw: string | null | undefined): VercelProjectLink | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as VercelProjectLink;
  } catch {
    return null;
  }
}

export function assertPreviewVercelLink(link: VercelProjectLink | null): PreviewVercelLinkCheck {
  if (!link) return { ok: false, reason: "missing_link" };

  const projectId = asTrimmedString(link.projectId);
  const projectName = asTrimmedString(link.projectName);
  const orgId = asTrimmedString(link.orgId);
  if (!projectId || !projectName || !orgId) {
    return { ok: false, reason: "malformed_link" };
  }

  for (const forbidden of FORBIDDEN_VERCEL_PROJECTS) {
    if (projectId === forbidden.projectId || projectName === forbidden.projectName) {
      return { ok: false, reason: forbidden.reason };
    }
  }

  if (
    projectId !== PREVIEW_VERCEL_PROJECT.projectId ||
    projectName !== PREVIEW_VERCEL_PROJECT.projectName ||
    orgId !== PREVIEW_VERCEL_PROJECT.orgId
  ) {
    return { ok: false, reason: "project_mismatch" };
  }

  return {
    ok: true,
    projectId: PREVIEW_VERCEL_PROJECT.projectId,
    projectName: PREVIEW_VERCEL_PROJECT.projectName,
    orgId: PREVIEW_VERCEL_PROJECT.orgId,
  };
}

function normalizeToken(token: string): string {
  return token.trim().toLowerCase();
}

function mentionsForbiddenProject(token: string): boolean {
  const value = token.trim();
  for (const forbidden of FORBIDDEN_VERCEL_PROJECTS) {
    if (value === forbidden.projectId || value === forbidden.projectName) return true;
  }
  return false;
}

function collectPositional(args: string[]): string[] {
  const positional: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";
    if (!arg) continue;
    if (arg === "--") {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (arg.startsWith("-")) {
      const flag = arg.includes("=") ? arg.slice(0, arg.indexOf("=")) : arg;
      if (!arg.includes("=") && VALUE_FLAGS.has(flag) && i + 1 < args.length) {
        i += 1;
      }
      continue;
    }
    positional.push(arg);
  }
  return positional;
}

export type PreviewVercelCommandCheck =
  | { ok: true; command: string }
  | {
      ok: false;
      reason:
        | "deploy_blocked"
        | "mutating_command_blocked"
        | "production_target_blocked"
        | "forbidden_project"
        | "missing_explicit_preview_project";
    };

/**
 * Fail closed for local Vercel CLI invocations.
 * Bare `vercel` deploys, so it is always refused.
 * Read commands must name the Preview project explicitly.
 */
export function assertPreviewOnlyVercelArgs(args: string[]): PreviewVercelCommandCheck {
  const tokens = args.map((arg) => String(arg ?? ""));
  if (tokens.some((token) => mentionsForbiddenProject(token))) {
    return { ok: false, reason: "forbidden_project" };
  }
  if (
    tokens.some((token) => {
      const normalized = normalizeToken(token);
      return (
        normalized === "--prod" ||
        normalized === "--production" ||
        normalized === "production" ||
        normalized === "-e=production" ||
        normalized === "--environment=production"
      );
    })
  ) {
    return { ok: false, reason: "production_target_blocked" };
  }

  const positional = collectPositional(tokens);
  if (positional.length === 0) {
    return { ok: false, reason: "deploy_blocked" };
  }

  const command = normalizeToken(positional[0] ?? "");
  if (command === "deploy" || command === "redeploy" || command === "promote" || command === "rollback") {
    return { ok: false, reason: "deploy_blocked" };
  }
  if (BLOCKED_COMMANDS.has(command)) {
    return { ok: false, reason: "mutating_command_blocked" };
  }

  if (command === "env") {
    const sub = normalizeToken(positional[1] ?? "ls");
    if (BLOCKED_ENV_SUBCOMMANDS.has(sub)) {
      return { ok: false, reason: "mutating_command_blocked" };
    }
  }
  if (command === "git") {
    const sub = normalizeToken(positional[1] ?? "");
    if (!sub || BLOCKED_GIT_SUBCOMMANDS.has(sub)) {
      return { ok: false, reason: "mutating_command_blocked" };
    }
  }
  if (command === "deploy-hooks") {
    const sub = normalizeToken(positional[1] ?? "list");
    if (BLOCKED_HOOK_SUBCOMMANDS.has(sub)) {
      return { ok: false, reason: "mutating_command_blocked" };
    }
  }

  const namedPreview =
    tokens.includes(PREVIEW_VERCEL_PROJECT.projectId) ||
    tokens.includes(PREVIEW_VERCEL_PROJECT.projectName) ||
    tokens.some((token, index) => {
      const prev = tokens[index - 1];
      return (
        (prev === "-p" || prev === "--project") &&
        (token === PREVIEW_VERCEL_PROJECT.projectId || token === PREVIEW_VERCEL_PROJECT.projectName)
      );
    });

  const projectScoped = new Set([
    "env",
    "list",
    "ls",
    "inspect",
    "logs",
    "project",
    "deploy-hooks",
    "git",
    "domains",
    "alias",
  ]);
  if (projectScoped.has(command) && command !== "project" && !namedPreview) {
    // `project inspect <name>` names the project as a positional argument.
    if (!(command === "inspect" && positional[1])) {
      return { ok: false, reason: "missing_explicit_preview_project" };
    }
  }
  if (command === "project") {
    const name = positional[2] ?? positional[1];
    if (normalizeToken(positional[1] ?? "") === "inspect") {
      if (name !== PREVIEW_VERCEL_PROJECT.projectName && name !== PREVIEW_VERCEL_PROJECT.projectId) {
        return { ok: false, reason: "missing_explicit_preview_project" };
      }
    }
  }
  if (command === "inspect") {
    const name = positional[1];
    if (name && name !== PREVIEW_VERCEL_PROJECT.projectName && name !== PREVIEW_VERCEL_PROJECT.projectId) {
      // Deployment URLs are allowed only when they belong to the Preview host family.
      if (!String(name).includes("commercia-free-opt-preview")) {
        return { ok: false, reason: "forbidden_project" };
      }
    }
  }

  return { ok: true, command };
}
