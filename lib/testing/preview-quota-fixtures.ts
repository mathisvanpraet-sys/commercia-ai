/**
 * Isolated Preview-only quota / org fixtures (no Production identities).
 *
 * These are in-memory blueprints for unit tests and a provisioning checklist.
 * Runtime Preview users must be created on livffvwtlwlyrfqetbwz Auth only.
 */

export const PREVIEW_SUPABASE_HOST = "livffvwtlwlyrfqetbwz.supabase.co";
export const PROD_SUPABASE_HOST = "syptbvgoahwbhxqotmdr.supabase.co";

export type FixtureRole =
  | "paused"
  | "premium"
  | "orgOwner"
  | "orgEditor"
  | "orgOutsider"
  | "free";

export type PreviewQuotaFixture = {
  role: FixtureRole;
  /** Disposable Preview email pattern — never Production domains for live auth. */
  emailLocalPart: string;
  emailDomain: "commercia-preview.test" | "example.com" | "inbox.test";
  plan: "free" | "premium" | "pro" | "business";
  stripeStatus: string | null;
  orgRole: "owner" | "admin" | "editor" | "viewer" | null;
  inOrganization: boolean;
  notes: string;
};

export const PREVIEW_QUOTA_FIXTURES: Record<
  Exclude<FixtureRole, "free">,
  PreviewQuotaFixture
> = {
  paused: {
    role: "paused",
    emailLocalPart: "smoke-paused",
    emailDomain: "commercia-preview.test",
    plan: "premium",
    stripeStatus: "paused",
    orgRole: null,
    inOrganization: false,
    notes: "effectivePlan must resolve to free; Premium tools denied",
  },
  premium: {
    role: "premium",
    emailLocalPart: "smoke-premium",
    emailDomain: "commercia-preview.test",
    plan: "premium",
    stripeStatus: "active",
    orgRole: null,
    inOrganization: false,
    notes: "Premium tools OK; live debit increments usage once",
  },
  orgOwner: {
    role: "orgOwner",
    emailLocalPart: "smoke-org-owner",
    emailDomain: "commercia-preview.test",
    plan: "business",
    stripeStatus: "active",
    orgRole: "owner",
    inOrganization: true,
    notes: "billing_user_id for shared org pool",
  },
  orgEditor: {
    role: "orgEditor",
    emailLocalPart: "smoke-org-editor",
    emailDomain: "commercia-preview.test",
    plan: "free",
    stripeStatus: null,
    orgRole: "editor",
    inOrganization: true,
    notes: "Debits owner Business pool via org_billing_for_user",
  },
  orgOutsider: {
    role: "orgOutsider",
    emailLocalPart: "smoke-org-outsider",
    emailDomain: "commercia-preview.test",
    plan: "free",
    stripeStatus: null,
    orgRole: null,
    inOrganization: false,
    notes: "Must not access foreign establishment / org creations",
  },
};

export function fixtureEmail(fixture: PreviewQuotaFixture, stamp = "local"): string {
  return `${fixture.emailLocalPart}+${stamp}@${fixture.emailDomain}`;
}

export function assertPreviewOnlyHost(host: string): void {
  if (host === PROD_SUPABASE_HOST) {
    throw new Error("Production Supabase host refused for Preview fixtures");
  }
  if (host && host !== PREVIEW_SUPABASE_HOST) {
    throw new Error(`Unexpected Supabase host for Preview fixtures: ${host}`);
  }
}

/** Simulates entitlement resolution for fixture blueprints (mirrors A3 intent). */
export function effectivePlanForFixture(fixture: PreviewQuotaFixture): "free" | "premium" | "pro" | "business" {
  if (
    fixture.plan !== "free" &&
    fixture.stripeStatus &&
    ["paused", "canceled", "incomplete_expired"].includes(fixture.stripeStatus)
  ) {
    return "free";
  }
  return fixture.plan;
}

export type OrgIsolationCase = {
  actor: FixtureRole;
  targetEstablishmentOwnedBy: "orgOwner" | "foreign";
  expectAllowed: boolean;
};

export const ORG_ISOLATION_CASES: OrgIsolationCase[] = [
  { actor: "orgOwner", targetEstablishmentOwnedBy: "orgOwner", expectAllowed: true },
  { actor: "orgEditor", targetEstablishmentOwnedBy: "orgOwner", expectAllowed: true },
  { actor: "orgOutsider", targetEstablishmentOwnedBy: "orgOwner", expectAllowed: false },
  { actor: "orgEditor", targetEstablishmentOwnedBy: "foreign", expectAllowed: false },
];
