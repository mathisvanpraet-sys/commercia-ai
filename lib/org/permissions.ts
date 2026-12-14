import { orgRoleAtLeast, type OrgRole } from "./limits.ts";

export type OrgAction =
  | "org.read"
  | "org.billing"
  | "org.delete"
  | "members.read"
  | "members.invite"
  | "members.manage"
  | "establishments.read"
  | "establishments.write"
  | "campaigns.read"
  | "campaigns.write"
  | "content.generate"
  | "content.edit"
  | "content.view";

const MATRIX: Record<OrgAction, OrgRole> = {
  "org.read": "viewer",
  "org.billing": "owner",
  "org.delete": "owner",
  "members.read": "viewer",
  "members.invite": "admin",
  "members.manage": "admin",
  "establishments.read": "viewer",
  "establishments.write": "admin",
  "campaigns.read": "viewer",
  "campaigns.write": "editor",
  "content.generate": "editor",
  "content.edit": "editor",
  "content.view": "viewer",
};

export function canOrgRole(role: OrgRole, action: OrgAction) {
  return orgRoleAtLeast(role, MATRIX[action]);
}

export function assertOrgAction(role: OrgRole, action: OrgAction) {
  if (!canOrgRole(role, action)) {
    return { ok: false as const, error: "Permission insuffisante pour cette action." };
  }
  return { ok: true as const };
}
