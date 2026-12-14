import type { OrgRole } from "./limits.ts";

export type Organization = {
  id: string;
  name: string;
  billingUserId: string;
  createdAt: string;
};

export type OrganizationMember = {
  organizationId: string;
  userId: string;
  role: OrgRole;
  joinedAt: string;
  email?: string;
  name?: string;
};

export type OrganizationInvitation = {
  id: string;
  organizationId: string;
  email: string;
  role: Exclude<OrgRole, "owner">;
  expiresAt: string;
  invitedBy: string;
  createdAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  /** Present only when newly created (never stored plaintext). */
  acceptToken?: string;
};

export type Establishment = {
  id: string;
  organizationId: string;
  name: string;
  address: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
  logoUrl: string;
  brandPrimary: string;
  brandSecondary: string;
  description: string;
  commercialInfo: string;
  sector: string;
  isPrimary: boolean;
  archivedAt: string | null;
  createdAt: string;
};

export type OrgCampaignStatus =
  | "draft"
  | "to_prepare"
  | "scheduled"
  | "in_progress"
  | "completed"
  | "archived";

export type OrgCampaign = {
  id: string;
  organizationId: string;
  establishmentId: string | null;
  name: string;
  objective: string;
  description: string;
  status: OrgCampaignStatus;
  startsOn: string | null;
  endsOn: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type OrgCampaignContent = {
  id: string;
  campaignId: string;
  title: string;
  kind: string;
  body: string;
  creationId: string | null;
  sortOrder: number;
  createdAt: string;
};
